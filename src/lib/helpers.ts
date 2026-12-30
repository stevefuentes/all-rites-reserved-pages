import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';

export function readYaml<T = Record<string, unknown>>(
  filename: string,
  baseDir = 'content'
): T | undefined {
  try {
    const filePath = path.resolve(process.cwd(), baseDir, filename);
    const raw = fs.readFileSync(filePath, 'utf8');
    return YAML.parse(raw) as T;
  } catch {
    return undefined;
  }
}
export function toCssVars(entries: unknown): string | undefined {
  if (!Array.isArray(entries)) return undefined;

  const vars: string[] = [];

  for (const entry of entries) {
    if (!entry || typeof entry !== 'object') continue;
    const { name, value } = entry as { name?: unknown; value?: unknown };
    if (!name || value == null) continue;

    const cleanName = String(name).replace(/^--+/, '');
    vars.push(`--${cleanName}: ${value}`);
  }

  return vars.length ? vars.join('; ') : undefined;
}
export function initCategoryFilter({
  filterSelector = '[data-filter]',
  itemSelector = '[data-categories]',
  activeClass = 'is-active',
} = {}) {
  console.log('hi')
  if (typeof document === 'undefined') return;

  const filters = [...document.querySelectorAll<HTMLElement>(filterSelector)];
  const items = [...document.querySelectorAll<HTMLElement>(itemSelector)];
  if (!filters.length || !items.length) return;

  const applyFilter = (category: string) => {
  const showAll = !category || category === 'all';

  for (const btn of filters) {
    const isMatch = (btn.dataset.filter ?? 'all') === category;
    btn.classList.toggle(activeClass, isMatch);
    btn.setAttribute('aria-pressed', String(isMatch));
  }

  const updateItems = () => {
    for (const item of items) {
      const cats = (item.dataset.categories ?? '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      item.hidden = !showAll && !cats.includes(category);
    }
  };

  if ('startViewTransition' in document) {
    document.startViewTransition(updateItems);
  } else {
    updateItems();
  }
};

  for (const btn of filters) {
    if (btn.dataset.filterBound === 'true') continue;
    btn.dataset.filterBound = 'true';

    btn.addEventListener('click', () => {      
      applyFilter(btn.dataset.filter ?? 'all');
    });
  }

  applyFilter('all');
}