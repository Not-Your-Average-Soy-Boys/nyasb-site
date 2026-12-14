import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

const projects = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/projects' }),
  schema: z.object({
    catalogId: z.string(),
    title: z.string(),
    tagline: z.string(),
    category: z.enum(['app', 'game', 'tool', 'archive']),
    status: z.enum(['shipping', 'active', 'playtest', 'experiment', 'archive']),
    featured: z.boolean().default(false),
    order: z.number().default(100),
    year: z.string(),
    stack: z.array(z.string()).default([]),
    url: z.string().url().optional(),
    repoUrl: z.string().url().optional(),
    accent: z.enum(['cyan', 'amber', 'violet', 'emerald']).default('cyan'),
    highlights: z.array(z.string()).default([]),
  }),
});

const blog = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/blog' }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    pubDate: z.coerce.date(),
    updatedDate: z.coerce.date().optional(),
    author: z.enum(['spencer', 'sam', 'both']).default('both'),
    tags: z.array(z.string()).default([]),
    projects: z.array(z.string()).default([]),
    week: z.string().optional(),
    draft: z.boolean().default(false),
  }),
});

export const collections = { projects, blog };
