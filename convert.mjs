import fs from 'node:fs';
import path from 'node:path';

const INPUT_DIR = 'content/works';
const OUTPUT_FILE = 'content/works.yml';

function extractFrontmatterAndBody(raw) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n([\s\S]*))?$/);
  if (!match) return { frontmatter: raw, body: '' };
  return {
    frontmatter: match[1],
    body: (match[2] ?? '').trim(),
  };
}

function parseFrontmatter(text) {
  const obj = {};
  let currentKey = null;

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/\r$/, '');
    if (!line.trim() || line.trim().startsWith('#')) continue;

    const listMatch = line.match(/^\s*-\s+(.*)$/);
    if (listMatch && currentKey) {
      if (!Array.isArray(obj[currentKey])) obj[currentKey] = [];
      obj[currentKey].push(unquote(listMatch[1].trim()));
      continue;
    }

    const kvMatch = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (kvMatch) {
      const [, key, rawVal] = kvMatch;
      currentKey = key;
      const val = rawVal.trim();

      if (val === '') {
        obj[key] = [];
      } else if (/^-?\d+(\.\d+)?$/.test(val)) {
        obj[key] = Number(val);
      } else {
        obj[key] = unquote(val);
      }
    }
  }

  return obj;
}

function unquote(val) {
  if (
    (val.startsWith('"') && val.endsWith('"')) ||
    (val.startsWith("'") && val.endsWith("'"))
  ) {
    return val.slice(1, -1);
  }
  return val;
}

function formatScalar(val) {
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  const str = String(val);
  if (/[:#[\]{}&*!|>'"%@`]|^\s|\s$/.test(str)) {
    return `"${str.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
  }
  return str;
}

const files = fs
  .readdirSync(INPUT_DIR, { withFileTypes: true })
  .filter((d) => d.isFile() && d.name.endsWith('.md') && !d.name.startsWith('.'))
  .map((d) => d.name)
  .sort();

const items = files.map((file) => {
  const raw = fs.readFileSync(path.join(INPUT_DIR, file), 'utf8');
  const { frontmatter, body } = extractFrontmatterAndBody(raw);
  const item = parseFrontmatter(frontmatter);

  if (body && !item.description) {
    item.description = body;
  }

  return item;
});

items.sort(
  (a, b) =>
    (typeof a.order === 'number' ? a.order : Number.MAX_SAFE_INTEGER) -
    (typeof b.order === 'number' ? b.order : Number.MAX_SAFE_INTEGER)
);

const lines = ['items:'];
for (const item of items) {
  const keys = Object.keys(item);
  if (keys.length === 0) continue;

  keys.forEach((key, idx) => {
    const val = item[key];
    const prefix = idx === 0 ? '  - ' : '    ';

    if (Array.isArray(val)) {
      lines.push(`${prefix}${key}:`);
      for (const entry of val) {
        lines.push(`      - ${formatScalar(entry)}`);
      }
    } else {
      lines.push(`${prefix}${key}: ${formatScalar(val)}`);
    }
  });
}

fs.writeFileSync(OUTPUT_FILE, `${lines.join('\n')}\n`, 'utf8');
console.log(`Wrote ${items.length} items to ${OUTPUT_FILE}`);