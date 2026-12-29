const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { PGlite } = require('@electric-sql/pglite');

const manager = '00000000-0000-4000-8000-000000000001';
const student = '00000000-0000-4000-8000-000000000002';
const coach = '00000000-0000-4000-8000-000000000003';

test('training membership and progress in PostgreSQL', async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  // Supply only the Supabase identities and profiles the migration depends on.
  await db.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    grant usage on schema auth to authenticated;
    create function auth.uid() returns uuid language sql stable as $$
      select current_setting('request.jwt.claim.sub')::uuid;
    $$;
    create table auth.users (id uuid primary key, email text unique, email_confirmed_at timestamptz);
    create table public.profiles (id uuid primary key, username text);
    insert into auth.users values
      ('${manager}', 'manager@ssl.test', now()),
      ('${student}', 'student@ssl.test', null),
      ('${coach}', 'coach@ssl.test', now());
    insert into public.profiles values ('${student}', 'student');
  `);
  await db.exec(readFileSync(join(__dirname, '../supabase/migrations/012_training.sql'), 'utf8'));
  await db.exec(`insert into training_members (user_id, email, member_role) values
    ('${manager}', 'manager@ssl.test', 'manager'),
    ('${coach}', 'coach@ssl.test', 'instructor'),
    (null, 'student@ssl.test', 'student')`);

  async function as(id) {
    await db.exec('set role authenticated');
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [id]);
  }
  async function changeEmail(email) {
    await db.exec('reset role');
    await db.query('update auth.users set email = $1, email_confirmed_at = now() where id = $2', [email, student]);
    await as(student);
  }
  async function scalar(sql, params) {
    const { rows } = await db.query(`select ${sql}`, params, { rowMode: 'array' });
    return rows[0][0];
  }
  const membership = () => scalar('training_membership()');
  const grant = (email, role) => scalar('set_training_access($1, $2)', [email, role]);
  const progress = () => scalar("(select status from training_progress where module_id = '00')");
  const claim = async () => {
    await changeEmail('student@ssl.test');
    assert.equal(await membership(), 'student');
    await db.query("insert into training_progress values ($1, '00', 'help')", [student]);
  };
  async function scenario(name, run) {
    await t.test(name, async () => {
      await db.exec('begin');
      try {
        await run();
      } finally {
        await db.exec('rollback');
      }
    });
  }

  await scenario('only a confirmed account can claim; instructors see help but cannot manage access', async () => {
    await as(student);
    assert.equal(await membership(), null);
    await claim();
    assert.equal(await scalar('count(*) from training_roster()'), 0);
    assert.equal(await grant('student@ssl.test', 'instructor'), false);
    await as(coach);
    assert.equal(await progress(), null);
    assert.equal(await scalar("progress->>'00' from training_roster() where username = 'student'"), 'help');
    assert.equal(await scalar('count(*) from training_access_list()'), 0);
    assert.equal(await grant('student@ssl.test', 'revoke'), false);
    await assert.rejects(db.query("insert into training_progress values ($1, '01', 'passed')", [student]), { code: '42501' });
  });

  await scenario('revoking disables access and restoring retains progress', async () => {
    await claim();
    await as(manager);
    assert.equal(await grant('student@ssl.test', 'revoke'), true);
    await as(student);
    assert.equal(await membership(), null);
    assert.equal(await progress(), null);
    await as(manager);
    assert.equal(await grant('student@ssl.test', 'instructor'), true);
    await as(student);
    assert.equal(await membership(), 'instructor');
    assert.equal(await progress(), 'help');
  });

  await scenario('a changed address must be confirmed before rebinding', async () => {
    await claim();
    await db.exec(`reset role; update auth.users set email = 'new@ssl.test', email_confirmed_at = null where id = '${student}'`);
    await as(manager);
    assert.equal(await grant('new@ssl.test', 'student'), false);
    assert.equal(await scalar("count(*) from training_access_list() where email = 'new@ssl.test'"), 0);
    await as(student);
    assert.equal(await membership(), null);
  });

  for (const destination of ['new', 'pending', 'revoked']) {
    await scenario(`email change: explicit rebind to a ${destination} address preserves progress`, async () => {
      await claim();
      await as(manager);
      if (destination !== 'new') assert.equal(await grant('new@ssl.test', 'instructor'), true);
      if (destination === 'revoked') assert.equal(await grant('new@ssl.test', 'revoke'), true);
      await changeEmail('new@ssl.test');
      assert.equal(await membership(), null);
      await as(manager);
      const changed = () => scalar("email_changed from training_access_list() where email = 'student@ssl.test'");
      assert.equal(await changed(), true);
      assert.equal(await grant('student@ssl.test', 'instructor'), false);
      assert.equal(await grant('student@ssl.test', 'revoke'), true);
      assert.equal(await changed(), true);
      assert.equal(await grant('student@ssl.test', 'student'), false);
      assert.equal(await grant('new@ssl.test', 'student'), true);
      assert.equal(await scalar("count(*) from training_access_list() where email = 'student@ssl.test'"), 0);
      await as(student);
      assert.equal(await membership(), 'student');
      assert.equal(await progress(), 'help');
    });
  }

  await scenario('recycled addresses cannot transfer a bound membership or change a manager', async () => {
    await claim();
    await db.exec(`reset role; update auth.users set email = 'next@ssl.test' where id = '${coach}'`);
    await changeEmail('coach@ssl.test');
    await as(manager);
    assert.equal(await grant('coach@ssl.test', 'instructor'), false);
    assert.equal(await grant('manager@ssl.test', 'student'), false);
    assert.equal(await grant('manager@ssl.test', 'revoke'), false);
    await as(student);
    assert.equal(await membership(), null);
    await as(manager);
    assert.equal(await grant('next@ssl.test', 'instructor'), true);
    assert.equal(await grant('coach@ssl.test', 'student'), true);
    await as(coach);
    assert.equal(await membership(), 'instructor');
    assert.equal(await progress(), null);
    await as(student);
    assert.equal(await membership(), 'student');
    assert.equal(await progress(), 'help');
  });
});
