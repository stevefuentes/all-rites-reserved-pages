
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';

const configPath = '.pages.yml';
const outputPath = 'src/content.config.ts';

if (!fs.existsSync(configPath)) {
  console.error('Missing .pages.yml');
  process.exit(1);
}

const config = YAML.parse(fs.readFileSync(configPath, 'utf8'));

if (!Array.isArray(config.content)) {
  throw new Error('.pages.yml must contain a content collection');
}

const collections = config.content.filter(
  (item) => item.type === 'collection'
);

if (!collections.length) {
  throw new Error('No collections found in .pages.yml');
}

function identifier(value) {
  const result = value
    .toLowerCase()
    .replace(/[^a-zA-Z0-9_$]/g, '_');

  return /^[a-zA-Z_$]/.test(result) ? result : `_${result}`;
}

// Generate a Zod schema for an individual field.
// Supports nested objects and arrays recursively.
function schemaFor(field) {
  if (!field.name || !field.type) {
    throw new Error('Every field needs a name and type');
  }

  // Rich-text body is stored as Markdown content,
  // not as a frontmatter property.
  if (field.name === 'body' && field.type === 'rich-text') {
    return null;
  }

  let schema;

  switch (field.type) {
    case 'string':
    case 'text':
    case 'image':
    case 'file':
    case 'date':
    case 'datetime':
    case 'code':
    case 'color':
    case 'uuid':
    case 'reference':
    case 'rich-text':
      schema = 'z.string()';
      break;

    case 'number':
      schema = 'z.number()';
      break;
    case 'select': {
      const rawValues = field.options?.values;

      if (Array.isArray(rawValues) && rawValues.length > 0) {
        const enumValues = rawValues.map((item) => {
          if (typeof item === 'string') return item;
          if (item && typeof item === 'object' && item.value !== undefined) {
            return String(item.value);
          }
          throw new Error(
            `Invalid select option for field "${field.name}"`
          );
        });

        schema = `z.enum([${enumValues
          .map((v) => JSON.stringify(v))
          .join(', ')}])`;
      } else {
        schema = 'z.string()';
      }

      break;
    }
    case 'color': schema = 'z.string()'; break;
    case 'boolean':
      schema = 'z.boolean()';
      break;

    case 'object': {
      if (!Array.isArray(field.fields)) {
        throw new Error(
          `Object field "${field.name}" must contain nested fields`
        );
      }

      const nestedFields = field.fields
        .map((nestedField) => {
          const nestedSchema = schemaFor(nestedField);

          if (!nestedSchema) return null;

          return `      ${JSON.stringify(nestedField.name)}: ${nestedSchema},`;
        })
        .filter(Boolean);

      schema = [
        'z.object({',
        ...nestedFields,
        '    })',
      ].join('\n');

      break;
    }

    default:
      throw new Error(
        `Unsupported Pages CMS field type "${field.type}" ` +
        `for field "${field.name}"`
      );
  }

  // Support list: true, list configuration objects,
  // and multiple select/reference fields.
  const isList =
    Boolean(field.list) ||
    field.options?.multiple === true;

  if (isList) {
    schema = `z.array(${schema})`;

    if (typeof field.list === 'object') {
      if (field.list.min !== undefined) {
        schema += `.min(${field.list.min})`;
      }

      if (field.list.max !== undefined) {
        schema += `.max(${field.list.max})`;
      }
    }

    if (field.options?.min !== undefined) {
      schema += `.min(${field.options.min})`;
    }

    if (field.options?.max !== undefined) {
      schema += `.max(${field.options.max})`;
    }
  }

  // Apply default values.
  if (field.default !== undefined) {
    schema += `.default(${JSON.stringify(field.default)})`;
  } else if (field.required !== true) {
    schema += '.optional()';
  }

  return schema;
}

// Build the generated Astro content config.
const lines = [
  "import { defineCollection } from 'astro:content';",
  "import { glob } from 'astro/loaders';",
  "import { z } from 'astro/zod';",
  '',
  'export const collections = {',
];

const usedNames = new Set();

for (const collection of collections) {
  if (!collection.name || !collection.path) {
    throw new Error('Each collection needs a name and path');
  }

  const name = identifier(collection.name);

  if (usedNames.has(name)) {
    throw new Error(`Duplicate collection name: "${name}"`);
  }

  usedNames.add(name);

  const base = `./${collection.path.replace(/^\.\//, '')}`;

  lines.push(`  ${name}: defineCollection({`);
  lines.push('    loader: glob({');
  lines.push(`      base: ${JSON.stringify(base)},`);
  lines.push("      pattern: '**/*.md',");
  lines.push('    }),');
  lines.push('    schema: z.object({');

  for (const field of collection.fields ?? []) {
    const schema = schemaFor(field);

    if (schema) {
      lines.push(
        `      ${JSON.stringify(field.name)}: ${schema},`
      );
    }
  }

  lines.push('    }),');
  lines.push('  }),');
}

lines.push('};');
lines.push('');

fs.mkdirSync(path.dirname(outputPath), { recursive: true });

fs.writeFileSync(outputPath, lines.join('\n'));

console.log(`Generated ${outputPath}`);
console.log(`Collections: ${collections.map(c => c.name).join(', ')}`);
