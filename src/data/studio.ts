export interface Founder {
  id: 'spencer' | 'sam';
  name: string;
  handle: string;
  role: string;
  location: string;
  bio: string;
  links: {
    linkedin: string;
    github: string;
    twitter?: string;
    site?: string;
  };
}

export const STUDIO = {
  shortName: 'NYASB',
  name: 'Not Your Average Soy Boys',
  legalName: 'NYASB LLC',
  tagline:
    'Spencer Rhodes and Sam Richards — building consumer apps, multiplayer games, and developer tools in Boston.',
  heroTitle: 'Consumer apps, games, and developer tools built from scratch.',
  heroSub:
    'We are Spencer Rhodes and Sam Richards. We design, engineer, and ship software together in Boston — from App Store products and AI workflows to multiplayer games — and share what we build along the way.',
  location: 'Boston, MA',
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
      role: 'Co-founder',
      location: 'Boston, MA',
      bio: 'Software engineer in Boston at AdeptID. Previously worked on the data plane for AWS Resource Explorer, helped take Umax from zero to 8M iOS downloads as founding engineer, and researched learned indexes at Northeastern.',
      links: {
        linkedin: 'https://www.linkedin.com/in/williamsrhodes/',
        github: 'https://github.com/spenc-r',
        twitter: 'https://x.com/spencer5r',
        site: 'https://www.srhodes.net',
      },
    },
    {
      id: 'sam',
      name: 'Sam Richards',
      handle: '@SamORichards',
      role: 'Co-founder',
      location: 'Boston, MA',
      bio: 'Software engineer in Boston at AdeptID and Northeastern CS & Physics alumnus. Focused on turning rough ideas into polished iOS apps, full-stack web products, and multiplayer games.',
      links: {
        linkedin: 'https://www.linkedin.com/in/sam-o-richards/',
        github: 'https://github.com/SamORichards',
        twitter: 'https://x.com/Sam_O_Richards',
      },
    },
  ] satisfies Founder[],
};
