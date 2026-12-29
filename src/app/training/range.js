import 'server-only';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

// Only called after trainingAccess. No file paths come from URL parameters.
const repository = 'Security-Society-at-LSU/ectf-practice-range';
const ref = process.env.TRAINING_RANGE_REF || 'main';
export const rangeUrl = `https://github.com/${repository}/tree/${ref}`;
export const fileUrl = `https://github.com/${repository}/blob/${ref}`;

export async function readRange(file) {
  const checkout = process.env.TRAINING_RANGE_DIR;
  if (checkout && !process.env.VERCEL) {
    return readFile(/* turbopackIgnore: true */ join(checkout, file), 'utf8');
  }
  const token = process.env.TRAINING_RANGE_TOKEN;
  if (!token) throw new Error('Missing training source configuration');
  const response = await fetch(
    `https://api.github.com/repos/${repository}/contents/${file}?ref=${encodeURIComponent(ref)}`,
    {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github.raw+json' },
      cache: 'no-store',
      redirect: 'error',
    },
  );
  if (!response.ok) throw new Error('Unable to load private training material');
  return response.text();
}

// The range README is the catalog: [NN Title](training/NN-name.md) | goal | platform.
export async function getCatalog() {
  const readme = await readRange('README.md');
  const row = /^\| \[(0[0-7]) ([^\]]+)\]\((training\/\1-[a-z0-9-]+\.md)\) \| ([^|]+) \| ([^|]+) \|\r?$/gm;
  const modules = Array.from(readme.matchAll(row), ([, id, title, file, goal, platform]) =>
    ({ id, title, file, goal, platform }));
  if (modules.map(({ id }) => id).join() !== '00,01,02,03,04,05,06,07') {
    throw new Error('Unexpected training catalog');
  }
  const setup = readme.match(/^## Setup and first boot[^\n]*\n([\s\S]+)/m)?.[1];
  return { modules, setup };
}
