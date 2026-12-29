// Pure parser for the private range README catalog. No server-only imports.
export const moduleIds = ['00', '01', '02', '03', '04', '05', '06', '07'];

// The range README is the catalog: [NN Title](training/NN-name.md) | goal | platform.
// Cosmetic markdown differences are tolerated, but the ID and file path stay strict.
const rowPattern = /^\s*\|?\s*\[\s*(?<id>0[0-7])\s+(?<title>[^\]]+?)\s*\]\s*\(\s*(?<file>training\/\k<id>-[a-z0-9-]+\.md)\s*\)\s*\|\s*(?<goal>[^|]+?)\s*\|\s*(?<platform>[^|]+?)\s*\|?\s*$/;
const setupHeading = /^ {0,3}##\s+Setup\s+and\s+first\s+boot\b/i;
const h2Heading = /^ {0,3}##(?:\s|$)/;

function parseSetup(lines) {
  const start = lines.findIndex((line) => setupHeading.test(line));
  if (start === -1) return null;
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i += 1) {
    if (h2Heading.test(lines[i])) {
      end = i;
      break;
    }
  }
  const setup = lines.slice(start + 1, end).join('\n').trim();
  return setup || null;
}

export function parseCatalog(readme) {
  const lines = readme.split(/\r\n?|\n/);
  const modules = [];
  const seen = new Set();
  for (const line of lines) {
    const match = rowPattern.exec(line);
    if (!match) continue;
    const { id, title, file, goal, platform } = match.groups;
    if (seen.has(id)) continue;
    const lesson = {
      id,
      title: title.trim(),
      file,
      goal: goal.trim(),
      platform: platform.trim(),
    };
    if (!lesson.title || !lesson.goal || !lesson.platform) continue;
    seen.add(id);
    modules.push(lesson);
  }
  modules.sort((a, b) => a.id.localeCompare(b.id));
  return { modules, setup: parseSetup(lines) };
}

export function isRangeFile(file) {
  return file === 'README.md' || /^training\/0[0-7]-[a-z0-9-]+\.md$/.test(file);
}
