import 'server-only';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { isRangeFile, parseCatalog } from './catalog';

// Only called after trainingAccess. No file paths come from URL parameters.
const repository = 'Security-Society-at-LSU/ectf-practice-range';
const ref = process.env.TRAINING_RANGE_REF || 'main';
export const rangeUrl = `https://github.com/${repository}/tree/${ref}`;
export const fileUrl = `https://github.com/${repository}/blob/${ref}`;

export async function readRange(file) {
  if (!isRangeFile(file)) throw new Error('Invalid training file');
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
// A missing or malformed catalog must not take down training pages.
export async function getCatalog() {
  try {
    const readme = await readRange('README.md');
    return parseCatalog(readme);
  } catch {
    return { modules: [], setup: null };
  }
}
