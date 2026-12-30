import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';

const inputYml = 'all_rites_reserved_items.yml';
const outDir = 'src/content/works'; // adjust to match your .pages.yml path

fs.mkdirSync(outDir, { recursive: true });

const items = YAML.parse(fs.readFileSync(inputYml, 'utf8'));

function slugify(str) {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

for (const item of items) {
  const slug = slugify(item.title);
  const frontmatter = YAML.stringify({
    title: item.title,
    thumbnail: 'blob/main/media/' + item.thumbnail,
    categories: item.categories ?? [],
    ...(item.url ? { url: item.url } : {}),
  });

  const md = `---\n${frontmatter}---\n`;
  fs.writeFileSync(path.join(outDir, `2026-12-29-${slug}.md`), md);
  console.log(`Created ${slug}.md`);
}