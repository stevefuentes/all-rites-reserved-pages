import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

export const collections = {
  works: defineCollection({
    loader: glob({
      base: "./content/works",
      pattern: '**/*.md',
    }),
    schema: z.object({
      "title": z.string().optional(),
      "description": z.string().optional(),
      "vimeo": z.string().optional(),
    }),
  }),
};
