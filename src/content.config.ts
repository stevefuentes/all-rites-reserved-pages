import { defineCollection } from 'astro:content';
import { file } from 'astro/loaders';
import { z } from 'astro/zod';
import YAML from 'yaml';

export const collections = {
  works: defineCollection({
    loader: file("./content/works.yml", {
      parser: (text) => {
        const parsed = YAML.parse(text);
        if (!parsed || typeof parsed !== "object") return [];
        if (Array.isArray(parsed)) {
          return parsed.map((row, index) => ({ id: String(row?.id ?? index), ...row }));
        }
        if (Array.isArray(parsed?.["items"])) {
          return parsed["items"].map((row, index) => ({ id: String(row?.id ?? index), ...row }));
        }
        return [{ id: String(parsed?.id ?? "works"), ...parsed }];
      },
    }),
    schema: z.object({
      id: z.string(),
      "title": z.string().optional(),
      "thumbnail": z.string().optional(),
      "description": z.string().optional(),
      "vimeo": z.string().optional(),
      "categories": z.array(z.enum(["narrative", "documentary", "commercial-branded", "installation"])).optional(),
    }),
  }),
  facts: defineCollection({
    loader: file("./content/facts.yml", {
      parser: (text) => {
        const parsed = YAML.parse(text);
        if (!parsed || typeof parsed !== "object") return [];
        if (Array.isArray(parsed)) {
          return parsed.map((row, index) => ({ id: String(row?.id ?? index), ...row }));
        }
        if (Array.isArray(parsed?.["items"])) {
          return parsed["items"].map((row, index) => ({ id: String(row?.id ?? index), ...row }));
        }
        return [{ id: String(parsed?.id ?? "facts"), ...parsed }];
      },
    }),
    schema: z.object({
      id: z.string(),
      "image": z.string().optional(),
      "bio": z.string().optional(),
    }),
  }),
  theme: defineCollection({
    loader: file("./content/theme.yml", {
      parser: (text) => {
        const parsed = YAML.parse(text);
        if (!parsed || typeof parsed !== "object") return [];
        if (Array.isArray(parsed)) {
          return parsed.map((row, index) => ({ id: String(row?.id ?? index), ...row }));
        }
        if (Array.isArray(parsed?.["items"])) {
          return parsed["items"].map((row, index) => ({ id: String(row?.id ?? index), ...row }));
        }
        return [{ id: String(parsed?.id ?? "theme"), ...parsed }];
      },
    }),
    schema: z.object({
      id: z.string(),
      "cssVars": z.array(z.union([
        z.object({
          "_block": z.literal("color_var"),
          "name": z.string().optional(),
          "value": z.string().optional(),
        }),
        z.object({
          "_block": z.literal("text_var"),
          "name": z.string().optional(),
          "value": z.string().optional(),
        }),
      ])).optional(),
    }),
  }),
  settings: defineCollection({
    loader: file("./content/settings.yml", {
      parser: (text) => {
        const parsed = YAML.parse(text);
        if (!parsed || typeof parsed !== "object") return [];
        if (Array.isArray(parsed)) {
          return parsed.map((row, index) => ({ id: String(row?.id ?? index), ...row }));
        }
        if (Array.isArray(parsed?.["items"])) {
          return parsed["items"].map((row, index) => ({ id: String(row?.id ?? index), ...row }));
        }
        return [{ id: String(parsed?.id ?? "settings"), ...parsed }];
      },
    }),
    schema: z.object({
      id: z.string(),
      "general": z.object({
        "email": z.string().optional(),
      }).optional(),
      "header": z.object({
        "logo": z.string().optional(),
        "navigation_links": z.array(z.object({
          "label": z.string(),
          "url": z.string(),
        })).optional(),
      }).optional(),
      "footer": z.object({
        "links": z.array(z.object({
          "label": z.string(),
          "url": z.string(),
        })).optional(),
      }).optional(),
    }),
  }),
};
