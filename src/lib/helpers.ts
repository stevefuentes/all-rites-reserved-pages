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