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