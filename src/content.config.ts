import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

const screenshotSchema = z.object({
  src: z.string(),
  alt: z.string(),
  caption: z.string().optional(),
  kind: z.enum(['desktop', 'phone', 'wide', 'card']).default('wide'),
});

const themeSchema = z.object({
  surface: z.string(),
  surfaceAlt: z.string().optional(),
  ink: z.string(),
  inkMuted: z.string(),
  accent: z.string(),
  accentInk: z.string().default('#ffffff'),
  border: z.string(),
  dark: z.boolean().default(false),
  serifTitle: z.boolean().default(false),
});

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
    urlLabel: z.string().optional(),
    repoUrl: z.string().url().optional(),
    icon: z.string().optional(),
    cover: z.string().optional(),
    coverTall: z.string().optional(),
    screenshots: z.array(screenshotSchema).default([]),
    theme: themeSchema.optional(),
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
