import rss from '@astrojs/rss';
import type { APIContext } from 'astro';
import { STUDIO } from '../data/studio';
import { getPublishedPosts } from '../utils/content';

export async function GET(context: APIContext) {
  const posts = await getPublishedPosts();
  return rss({
    title: `${STUDIO.shortName} — Weekly Devlog`,
    description: STUDIO.tagline,
    site: context.site ?? STUDIO.siteUrl,
    items: posts.map((post) => ({
      title: post.data.title,
      description: post.data.description,
      pubDate: post.data.pubDate,
      link: `/blog/${post.id}/`,
    })),
    customData: '<language>en-us</language>',
  });
}
