export interface Founder {
  id: 'spencer' | 'sam';
  name: string;
  handle: string;
  role: string;
  location: string;
  bio: string;
  focus: string[];
  links: {
    github: string;
    twitter?: string;
    site?: string;
    linkedin?: string;
  };
}

export const STUDIO = {
  shortName: 'NYASB',
  name: 'Not Your Average Soy Boys',
  legalName: 'NYASB LLC',
  tagline: 'Two engineers in Boston building apps, multiplayer games, and weird tools — and writing down what actually happened along the way.',
  heroTitle: 'A software & game studio run on curiosity and late-night commits.',
  heroSub:
    'We are Spencer Rhodes and Sam Richards. Most of what we build lives in our GitHub organization: iOS apps, Unreal and Unity multiplayer prototypes, AI workflows, and developer tools we actually use every day.',
  location: 'Boston, MA',
  coords: '42.3601°N 71.0589°W',
  email: 'nyasb.devs@gmail.com',
  githubOrg: 'https://github.com/Not-Your-Average-Soy-Boys',
  siteUrl: 'https://www.nyasb.com',
  umami: {
    scriptUrl: 'https://umami.nyasb.com/script.js',
    websiteId: '10d78d0e-0afe-457c-9d81-b2bb69736303',
  },
  contactEndpoint: 'https://nyasb-contact.kitwiseapp.workers.dev/api/contact',
  founders: [
    {
      id: 'spencer',
      name: 'Spencer Rhodes',
      handle: '@spenc-r',
      role: 'Co-founder · Systems, AI Tooling & Graphics',
      location: 'Boston, MA',
      bio: 'Software engineer focused on distributed systems, agent workflows, mobile apps, and procedural graphics. Previously AWS data plane, founding engineer at Umax, and systems research at Northeastern.',
      focus: ['Distributed Systems', 'Swift & iOS', 'AI Agents', 'Shaders & Graphics'],
      links: {
        github: 'https://github.com/spenc-r',
        twitter: 'https://x.com/spencer5r',
        site: 'https://www.srhodes.net',
        linkedin: 'https://www.linkedin.com/in/williamsrhodes/',
      },
    },
    {
      id: 'sam',
      name: 'Sam Richards',
      handle: '@SamORichards',
      role: 'Co-founder · Product, Games & Full-Stack',
      location: 'Boston, MA',
      bio: 'Engineer and builder obsessing over crisp product craft, multiplayer game feel, full-stack Cloudflare infrastructure, and shipping ambitious side projects from prototype to App Store.',
      focus: ['Product Engineering', 'Unity & Unreal', 'Cloudflare Workers', 'iOS & Flutter'],
      links: {
        github: 'https://github.com/SamORichards',
        twitter: 'https://x.com/Sam_O_Richards',
      },
    },
  ] satisfies Founder[],
};
