import { getCollection, type CollectionEntry } from 'astro:content';

export type ProjectEntry = CollectionEntry<'projects'>;
export type BlogEntry = CollectionEntry<'blog'>;

export async function getPublishedPosts(): Promise<BlogEntry[]> {
  const posts = await getCollection('blog', ({ data }) => {
    return import.meta.env.PROD ? !data.draft : true;
  });
  return posts.sort((a, b) => b.data.pubDate.valueOf() - a.data.pubDate.valueOf());
}

export async function getSortedProjects(): Promise<ProjectEntry[]> {
  const projects = await getCollection('projects');
  return projects.sort((a, b) => a.data.order - b.data.order);
}

export function formatDate(date: Date): string {
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function estimateReadingTime(body: string | undefined): string {
  if (!body) return '1 min read';
  const words = body.trim().split(/\s+/).filter(Boolean).length;
  const minutes = Math.max(1, Math.round(words / 220));
  return `${minutes} min read`;
}

export function formatAuthor(author: 'spencer' | 'sam' | 'both'): string {
  if (author === 'spencer') return 'Spencer Rhodes';
  if (author === 'sam') return 'Sam Richards';
  return 'Spencer & Sam';
}

export const CATEGORY_LABELS: Record<ProjectEntry['data']['category'], string> = {
  app: 'Apps',
  game: 'Games',
  tool: 'Dev Tools',
  archive: 'Archive',
};

export const STATUS_LABELS: Record<ProjectEntry['data']['status'], string> = {
  shipping: 'Shipping',
  active: 'In Active Dev',
  playtest: 'Playtesting',
  experiment: 'Prototype',
  archive: 'Archived',
};
