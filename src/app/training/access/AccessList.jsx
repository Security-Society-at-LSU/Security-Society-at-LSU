"use client";

import { useActionState, useState } from "react";
import { Badge, Button, Feedback, Field, Panel } from "@/components/ui/primitives";
import { changeAccess } from "../actions";
import styles from "../training.module.css";

export default function AccessList({ rows }) {
  const [result, submit, pending] = useActionState(changeAccess, null);
  const [search, setSearch] = useState("");
  const matches = rows.filter(({ email }) => email.includes(search.trim().toLowerCase()));
  const confirmChange = (email) => (event) => {
    const target = event.nativeEvent.submitter.value;
    const action = target === "revoke" ? "Revoke access" : `Grant ${target} access`;
    if (!window.confirm(`${action} for ${email}?`)) event.preventDefault();
  };
  return (
    <div className="grid gap-6">
      <Panel>
        <form action={submit} className={styles.add} aria-busy={pending}>
          <Field label="Account email" type="email" name="email" id="email" autoComplete="off" maxLength={254} required />
          <div className="lab-field">
            <label htmlFor="role">Role</label>
            <select className="lab-input" name="role" id="role"><option value="student">Student</option><option value="instructor">Instructor</option></select>
          </div>
          <Button disabled={pending}>Save access</Button>
        </form>
        <p className="lab-muted mt-4 text-sm">Add or update an email. No invitation is sent. Share the training link with the member; access starts when they visit with that verified email. GitHub permissions are separate.</p>
      </Panel>
      {result && <Feedback tone={result.error ? "error" : "info"}>{result.error || result.message}</Feedback>}
      <Field label="Find a member" type="search" id="search" value={search} onChange={(event) => setSearch(event.target.value)} />
      <ul className={styles.members}>
        {matches.map(({ email, member_role: role, state, email_changed: emailChanged }) => {
          const lockedToAccount = state === "Email changed" || Boolean(emailChanged);
          return (
            <li key={email}>
              <div>
                <strong>{email}</strong>
                <p className="lab-muted capitalize">{role}</p>
                {lockedToAccount && <p className="lab-muted text-sm">Account email changed — grant the current verified email to rebind.</p>}
              </div>
              <Badge tone={state === "Active" ? "active" : state === "Pending" ? "workshop" : "neutral"}>{state}</Badge>
              {role !== "manager" && (lockedToAccount ? (
                state !== "Revoked" && (
                  <form action={submit} className="lab-actions" aria-label={`Access for ${email}`} onSubmit={confirmChange(email)}>
                    <input type="hidden" name="email" value={email} />
                    <Button variant="secondary" disabled={pending} name="role" value="revoke">Revoke</Button>
                  </form>
                )
              ) : (
                <form action={submit} className="lab-actions" aria-label={`Access for ${email}`} onSubmit={confirmChange(email)}>
                  <input type="hidden" name="email" value={email} />
                  {state === "Revoked" ? <Button variant="secondary" disabled={pending} name="role" value={role}>Restore</Button> : <>
                    <Button variant="secondary" disabled={pending} name="role" value={role === "student" ? "instructor" : "student"}>{role === "student" ? "Make instructor" : "Make student"}</Button>
                    <Button variant="secondary" disabled={pending} name="role" value="revoke">Revoke</Button>
                  </>}
                </form>
              ))}
            </li>
          );
        })}
      </ul>
      {!matches.length && <p className="lab-muted">No matching members.</p>}
    </div>
  );
}
