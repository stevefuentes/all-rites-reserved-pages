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
  throw new Error('.pages.yml must contain a content array');
}

const collections = config.content.filter((item) => item.type === 'collection');
const fileEntries = config.content.filter((item) => item.type === 'file');

if (!collections.length && !fileEntries.length) {
  throw new Error('No collections or file entries found in .pages.yml');
}

function identifier(value) {
  const result = value
    .toLowerCase()
    .replace(/[^a-zA-Z0-9_$]/g, '_');

  return /^[a-zA-Z_$]/.test(result) ? result : `_${result}`;
}

// Generate a Zod schema for an individual field.
// Supports nested objects, blocks, and arrays recursively.
function schemaFor(field, baseIndent = 6) {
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
          const nestedSchema = schemaFor(nestedField, baseIndent + 2);
          if (!nestedSchema) return null;
          return `${' '.repeat(baseIndent + 2)}${JSON.stringify(nestedField.name)}: ${nestedSchema},`;
        })
        .filter(Boolean);

      schema = [
        'z.object({',
        ...nestedFields,
        `${' '.repeat(baseIndent)}})`,
      ].join('\n');

      break;
    }

    case 'block': {
      if (Array.isArray(field.blocks) && field.blocks.length > 0) {
        const blockSchemas = field.blocks.map((block) => {
          const nestedFields = (block.fields ?? [])
            .map((nestedField) => {
              const nestedSchema = schemaFor(nestedField, baseIndent + 4);
              if (!nestedSchema) return null;
              return `${' '.repeat(baseIndent + 4)}${JSON.stringify(nestedField.name)}: ${nestedSchema},`;
            })
            .filter(Boolean);

      const typeLiteral = block.name
            ? `${' '.repeat(baseIndent + 4)}"_block": z.literal(${JSON.stringify(block.name)}),`
            : '';

          return [
            'z.object({',
            typeLiteral,
            ...nestedFields,
            `${' '.repeat(baseIndent + 2)}})`,
          ]
            .filter(Boolean)
            .join('\n');
        });

        schema =
          blockSchemas.length === 1
            ? blockSchemas[0]
            : `z.union([\n${blockSchemas.map((s) => `${' '.repeat(baseIndent + 2)}${s}`).join(',\n')},\n${' '.repeat(baseIndent)}])`;
      } else if (Array.isArray(field.fields) && field.fields.length > 0) {
        const nestedFields = field.fields
          .map((nestedField) => {
            const nestedSchema = schemaFor(nestedField, baseIndent + 2);
            if (!nestedSchema) return null;
            return `${' '.repeat(baseIndent + 2)}${JSON.stringify(nestedField.name)}: ${nestedSchema},`;
          })
          .filter(Boolean);

        schema = [
          'z.object({',
          ...nestedFields,
          `${' '.repeat(baseIndent)}})`,
        ].join('\n');
      } else {
        schema = 'z.record(z.string(), z.unknown())';
      }

      break;
    }

    default:
      throw new Error(
        `Unsupported Pages CMS field type "${field.type}" ` +
        `for field "${field.name}"`
      );
  }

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

  if (field.default !== undefined) {
    schema += `.default(${JSON.stringify(field.default)})`;
  } else if (field.required !== true) {
    schema += '.optional()';
  }

  return schema;
}

const usesYamlParserInFileLoader = fileEntries.some((entry) =>
  /\.(ya?ml)$/i.test(entry.path ?? '')
);

const loaderImports = [
  fileEntries.length > 0 ? 'file' : null,
  collections.length > 0 ? 'glob' : null,
].filter(Boolean);

const lines = [
  "import { defineCollection } from 'astro:content';",
  `import { ${loaderImports.join(', ')} } from 'astro/loaders';`,
  "import { z } from 'astro/zod';",
];

if (usesYamlParserInFileLoader) {
  lines.push("import YAML from 'yaml';");
}

lines.push('', 'export const collections = {');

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
    const schema = schemaFor(field, 6);
    if (schema) {
      lines.push(`      ${JSON.stringify(field.name)}: ${schema},`);
    }
  }

  lines.push('    }),');
  lines.push('  }),');
}

for (const entry of fileEntries) {
  if (!entry.name || !entry.path) {
    throw new Error('Each file entry needs a name and path');
  }

  const name = identifier(entry.name);
  if (usedNames.has(name)) {
    throw new Error(`Duplicate collection name: "${name}"`);
  }
  usedNames.add(name);

  const base = `./${entry.path.replace(/^\.\//, '')}`;
  const isYaml = /\.(ya?ml)$/i.test(entry.path);

  const listWrapper = (entry.fields ?? []).find(
    (f) => f.type === 'object' && f.list && Array.isArray(f.fields)
  );

lines.push(`  ${name}: defineCollection({`);

  if (isYaml || listWrapper) {
    const listKey = listWrapper?.name ?? 'items';
    const fallbackId = JSON.stringify(name);
    lines.push(`    loader: file(${JSON.stringify(base)}, {`);
    lines.push('      parser: (text) => {');
    lines.push(
      isYaml
        ? '        const parsed = YAML.parse(text);'
        : '        const parsed = JSON.parse(text);'
    );
    lines.push('        if (!parsed || typeof parsed !== "object") return [];');
    lines.push('        if (Array.isArray(parsed)) {');
    lines.push('          return parsed.map((row, index) => ({ id: String(row?.id ?? index), ...row }));');
    lines.push('        }');
    lines.push(`        if (Array.isArray(parsed?.[${JSON.stringify(listKey)}])) {`);
    lines.push(`          return parsed[${JSON.stringify(listKey)}].map((row, index) => ({ id: String(row?.id ?? index), ...row }));`);
    lines.push('        }');
    lines.push(`        return [{ id: String(parsed?.id ?? ${fallbackId}), ...parsed }];`);
    lines.push('      },');
    lines.push('    }),');
  } else {
    lines.push(`    loader: file(${JSON.stringify(base)}),`);
  }
  lines.push('    schema: z.object({');
  lines.push('      id: z.string(),');

  const recordFields = listWrapper ? listWrapper.fields : (entry.fields ?? []);
  for (const field of recordFields) {
    const schema = schemaFor(field, 6);
    if (schema) {
      lines.push(`      ${JSON.stringify(field.name)}: ${schema},`);
    }
  }

  lines.push('    }),');
  lines.push('  }),');
}

lines.push('};', '');

fs.mkdirSync(path.dirname(outputPath), { recursive: true });
fs.writeFileSync(outputPath, lines.join('\n'));

const allNames = [...collections, ...fileEntries].map((c) => c.name);
console.log(`Generated ${outputPath}`);
console.log(`Entries: ${allNames.join(', ')}`);