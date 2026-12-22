import type { V2Image, V2Video } from "./types";

export type HomeRedesignHeroTab = {
  id: string;
  label: string;
  kicker: string;
  prompt: string;
  ratio: string;
  clip: string;
  ctaLabel: string;
  ctaHref: string;
};

export type HomeRedesignHeroPreview = {
  beforeLabel: string;
  beforeImage: V2Image;
  afterLabel: string;
  afterBadge: string;
  afterVideo: V2Video;
};

export type HomeRedesignCoreTool = {
  id: string;
  title: string;
  io: string;
  duration: string;
  description: string;
  href: string;
  ctaLabel: string;
  image: V2Image;
  video?: V2Video;
};

export type HomeRedesignScene = {
  id: string;
  label: string;
  scene: string;
  image: V2Image;
};

export type HomeRedesignActor = {
  id: string;
  name: string;
  gender: string;
  age: string;
  style: string;
  use: string;
  zone: string;
  rooms: string[];
  primaryImage: V2Image;
  video?: V2Video;
  scenes: HomeRedesignScene[];
  detailHref: string;
  createHref: string;
};

export type HomeRedesignStep = {
  number: string;
  title: string;
  description: string;
  image?: V2Image;
};

export type HomeRedesignPlatform = {
  id: string;
  platform: string;
  ratio: string;
  title: string;
  description: string;
  href: string;
  ctaLabel: string;
  image: V2Image;
  video?: V2Video;
};

export type HomeRedesignCase = {
  id: string;
  title: string;
  tool: string;
  shop: string;
  description: string;
  beforeLabel: string;
  beforeImage: V2Image;
  image: V2Image;
  video?: V2Video;
  href?: string;
  hrefLabel?: string;
};

export type HomeRedesignRelated = {
  label: string;
  description: string;
  href: string;
};

export type HomeRedesignData = {
  version: 1;
  hero: {
    eyebrow: string;
    title: string;
    lead: string;
    tabs: HomeRedesignHeroTab[];
    preview: HomeRedesignHeroPreview;
    trust: string[];
  };
  coreTools: {
    eyebrow: string;
    title: string;
    lead: string;
    items: HomeRedesignCoreTool[];
    moreText: string;
    moreLinks: { label: string; href: string }[];
  };
  scenes: {
    eyebrow: string;
    title: string;
    lead: string;
    zones: { id: string; label: string }[];
    rooms: { id: string; label: string }[];
    actors: HomeRedesignActor[];
    emptyText: string;
    libraryLabel: string;
    libraryHref: string;
    libraryNote: string;
  };
  steps: {
    eyebrow: string;
    title: string;
    lead: string;
    items: HomeRedesignStep[];
    flow: string[];
  };
  platforms: {
    eyebrow: string;
    title: string;
    lead: string;
    items: HomeRedesignPlatform[];
    industriesLabel: string;
    industries: { label: string; href: string }[];
  };
  cases: {
    eyebrow: string;
    title: string;
    lead: string;
    items: HomeRedesignCase[];
    moreHref: string;
    moreLabel: string;
  };
  pricing: {
    eyebrow: string;
    title: string;
    lead: string;
  };
  whatIs: {
    eyebrow: string;
    title: string;
    paragraphs: string[];
    tableTitle: string;
    columns: [string, string, string];
    rows: [string, string, string][];
  };
  faq: {
    title: string;
    lead: string;
  };
  cta: {
    title: string;
    lead: string;
    label: string;
    href: string;
    note?: string;
  };
  related: {
    eyebrow: string;
    title: string;
    lead?: string;
    links: HomeRedesignRelated[];
  };
};
