import { ExampleDirectory, ExampleGallerySection, TemplateDirectory, TemplatesIndexPage, templateDetailResolvers, type ExampleGalleryState } from "./template-directory";
import { BlogLandingPage } from "./blog-landing";
import { BlogDocumentPage } from "./blog-document";
import { BlogNeighbors, type BlogNeighborLink } from "./blog-neighbors";
import { BlogAuthorDirectory, BlogAuthorHero, BlogIndexStyles, type BlogAuthorCardView, type BlogAuthorHeroView } from "./blog-authors";
import { ContactPage } from "./contact-page";
import { BlogEngineeringPage } from "./blog-engineering";
import { PlatformDirectory } from "./platform-directory";
import { WorkspaceEntryBehavior } from "@/components/aidreamcapes-workspace/entry-behavior";
import { WorkspaceEntryLink } from "@/components/aidreamcapes-workspace/entry-link";
import { aidreamcapesV2ResponsiveImageProps, aidreamcapesV2ResponsivePosterSrc } from "@/lib/aidreamcapes-v2-responsive-images";
import { Adc2VideoPreview } from "./video-preview-card";
import { ACTOR_DETAIL_ROOT, actorDetailPath, actorFlatRedirectTarget } from "@/lib/aidreamcapes-workspace/media-detail";
import { buildActorPilotContentByName } from "@/lib/aidreamcapes-workspace/pilot-content";
import { listingPageHeading } from "@/lib/listing-pagination";
/* eslint-disable react/jsx-key -- block lists are [id, element] tuples; orderedBlocks renders each one inside a keyed Fragment. */
import type { SectionInstance } from "@/lib/types";
import { AidreamcapesV2ActorFilters, AidreamcapesV2ActorScenes, AidreamcapesV2ActorScenePicker, AidreamcapesV2HeroTabs, AidreamcapesV2TemplateFilters, AidreamcapesV2VideoHubBehavior } from "./behavior";
import { GuidesTutorialPage, isAidreamcapesGuidesSectionData } from "./guides-tutorial";
import { GuidesHubPage, isAidreamcapesGuidesHubData } from "./guides-hub";
import { GuidesHowtoPage, isAidreamcapesGuidesHowtoData } from "./guides-howto";
import { TeamCards,
  BRAND_NAME, RelatedLinkGroups, ThematicLinkChips, Boxes, Collage, QuickStart, CompanyDetails, CompareTableBlock, Crumbs, CtaBand, DefinitionBlock, StartNote, TextSections, withStartLinks, Faq, Gallery, GlossaryEntries, HeroMedia, Img, Intro, MakeToolGroup, Maker, MoreSections, PairGrid, PageHero, Plans, RichText, Section, SecHead, Single, Specs, Steps, TemplateGrid, ToolRow, VideoHubSpecModal, VideoHubToolsSection, ExampleGallery, EnrichmentOverview, EnrichmentBlockSection, FitSection, DirectorySpecs, DirectoryScenes, normalizeStepLabel, ActorScenePanel, SellerScenarioSection, ReasonsSection, TrustCards, ReviewWall, ClosingStatement, LinkCardsSection, AudienceTag,
} from "./parts";
import type { V2Company } from "./company";
import { Fragment, type CSSProperties, type ReactNode } from "react";
import { list, text, type V2Card, type V2CompareTable, type V2CreditPack, type V2CreditSchedule, type V2Data, type V2Definition, type V2DirectoryScene, type V2Examples, type V2Flow, type V2HeroMedia, type V2Image, type V2Item, type V2Maker, type V2PackDiscounts, type V2Plan, type V2PricingStep, type V2PricingTier, type V2Resolvers, type V2Section, type V2SectionPrompt, type V2SectionVideo, type V2SpecRow, type V2TextSection, type V2Tool, type V2ActorScenePicker, type V2SellerScenarioBlock, type V2BlockId, type V2CardBlock, type V2ReviewBlock, type V2ClosingBlock, type V2LinkCardBlock, type V2PickerPagination, type V2Video } from "./types";
import { VisualAfter, VisualDirectoryFilter, VisualFreshLook, VisualInput, VisualLimitations, VisualOverview, VisualOutputs, VisualPicker, VisualSizes, VisualSteps, VisualStrip, VisualUses } from "./visual";
import type { V2Visual, V2MoreSection } from "./types";
import { presetSourcePage } from "@/lib/aidreamcapes-workspace/preset-contract";
import { AidreamcapesV2PricingSection, AidreamcapesV2PromoBanner } from "./pricing";
import { AidreamcapesPricingPromoPopup, type PricingPromoPopupData } from "./promo-popup";
import { AIVIDEOSUGC_SITE_ID } from "@/lib/aidreamcapes-workspace/types";
import { AidreamcapesV2HeroOfferBadge, AidreamcapesV2PromoStrip } from "./promo";
import { AidreamcapesPricingPage } from "./pricing-page";
import { HomeExperienceSection } from "./home-experience";
import { HomeExperienceBehavior } from "./home-experience-behavior";
import { HomeWorkspaceFlowBehavior } from "./home-workspace-flow-behavior";
import { HOME_EXPERIENCE_KINDS, type HomeCampaignSections, type HomeExperienceData } from "./home-experience-types";
import { copyLabel } from "./types";
import "./home-experience.css";
import "./home-redesign.css";
import { HomeRedesign } from "./home-redesign";
import type { HomeRedesignData } from "./home-redesign-types";
import { HomeComposer, type HomeComposerData } from "./home-composer";
import { HomeComposerBehavior } from "./home-composer-behavior";
import { HomeBrandTools } from "./home-brand-tools";
import type { HomeBrandTool, HomeBrandToolsDemo } from "./home-brand-tools-types";
import { AIDREAMCAPES_V2_ACTOR_CARD_SIZES } from "./image-sizes";
import { AidreamcapesDirectoryLanding } from "./directory-landings";
import { AboutCompanyPage, type AboutCompanyData } from "./about-company";
import { CatalogCardsSection, DirectoryLandingV2, HeroModes, type V2CategoryCardsBlock, type V2DirectoryRedesignData, type V2HeroMode } from "./category-redesign";
import { PublicActorSceneModal, type PublicActorScene } from "./public-actor-scenes";

export const AIDREAMCAPES_V2_SECTION_TYPE = "aidreamcapes_v2_page";

const AIDREAMCAPES_HIDE_TOOL_VIDEO_IDS = new Set([
  "image-to-video",
  "url-to-video",
  "video-ads",
  "product-video",
  "product-videos",
  "before-after-video",
  "before-after-videos",
  "spokesperson-video",
  "spokesperson-videos",
  "text-to-video",
  "ai-twin"
]);

export function isAidreamcapesV2Section(section: SectionInstance | undefined): boolean {
  return section?.type === AIDREAMCAPES_V2_SECTION_TYPE;
}

type Props = { data: V2Data; r: V2Resolvers };

/** Quick-link label for a directory card: the stored label when present, else the facet slug title-cased ("beauty-skincare" -> "Beauty Skincare"). */
function directoryItemLabel(item: { label?: string; href: string }): string {
  const stored = (item.label ?? "").trim();
  if (stored) return stored;
  const slug = item.href.split("/").filter(Boolean).pop() ?? "";
  return slug.split("-").filter(Boolean).map((part) => part[0].toUpperCase() + part.slice(1)).join(" ");
}

function pickerSourcePage(data: V2Data): string | undefined {
  if (data.id === "home") return "/";
  const lastHref = data.breadcrumbs.at(-1)?.href;
  return presetSourcePage(lastHref);
}

function ctaTitle(data: V2Data, fallback: string): string {
  return text(data.ctaTitle) || fallback;
}

function ctaLead(data: V2Data, fallback: string): string {
  return text(data.ctaLead) || fallback;
}

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return value as Record<string, unknown>;
}
function faqGuideLink(value: unknown): { label: string; href: string } | undefined {
  const link = record(value);
  return typeof link.label === "string" && link.label.trim() && typeof link.href === "string" && link.href.trim()
    ? { label: link.label, href: link.href }
    : undefined;
}

function numberField(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : fallback;
}

// The "why use it" block shows on every layout once the page data lists benefits.
export function BenefitsSection({ data, r, fallbackTitle, eyebrow }: { data: V2Data; r: V2Resolvers; fallbackTitle: string; eyebrow?: string }) {
  const items = list<V2Item>(data.benefits);
  if (!items.length) return null;
  return <Section eyebrow={copyLabel(r, eyebrow ?? "Why use it")} lead={text(data.benefitsLead) || undefined} title={text(data.benefitsH2) || fallbackTitle}><Boxes items={items} r={r} /></Section>;
}


// The three-step heading falls back through the visual title to the same default as before.
export function stepsTitle(data: V2Data, visual: V2Visual | undefined): string {
  return text(data.stepsH2) || visual?.titles?.m2?.h2 || "Three steps";
}

function RelatedGroupsSection({ groups, r, title = "Related tools" }: { groups: { title: string; links: { label: string; href: string }[] }[]; r: V2Resolvers; title?: string }) {
  const visible = groups.filter((group) => group.links?.length);
  if (!visible.length) return null;
  return <Section eyebrow="Related tools" title={title}>
    <RelatedLinkGroups groups={visible} r={r} />
  </Section>;
}

function RelatedLinksSection({ links, r, title = "Related Pages", lead, eyebrow, compact = false }: { links: { label: string; href: string; description?: string }[]; r: V2Resolvers; title?: string; lead?: string; eyebrow?: string; compact?: boolean }) {
  if (!links.length) return null;
  if (compact) {
    return (
      <section className="sec vh-related">
        <div className="wrap">
          <SecHead eyebrow={eyebrow || copyLabel(r, "Related Pages")} lead={lead} title={copyLabel(r, title)} />
          <ThematicLinkChips links={links} r={r} />
        </div>
      </section>
    );
  }
  return <Section eyebrow={eyebrow || copyLabel(r, "Related Pages")} lead={lead} title={copyLabel(r, title)}>
    <ThematicLinkChips links={links} r={r} />
  </Section>;
}

// One block of a page: the id a page's `blockOrder` uses for it, and what it renders.
// "always" marks behavior scripts that stay on the page whatever the order.
type PageBlock = [V2BlockId | "always", ReactNode];

// The blocks a page adds through its own data. They render only when the page has them.
function pageOwnBlocks(data: V2Data, r: V2Resolvers, options: { videoHub?: boolean } = {}): PageBlock[] {
  return [
    ["reasons", <ReasonsSection block={data.reasons as V2CardBlock | undefined} r={r} />],
    ["platforms", <LinkCardsSection block={data.platformLinks as V2LinkCardBlock | undefined} eyebrow="Where it runs" r={r} />],
    ["trust", <TrustCards block={data.trust as V2CardBlock | undefined} r={r} />],
    ["reviews", <ReviewWall block={data.reviews as V2ReviewBlock | undefined} r={r} id={data.id === "home" ? "home-seller-examples" : undefined} videoHub={options.videoHub} videos={(data.homeExperience as { videos?: Record<string, V2Video> } | undefined)?.videos} />],
    ["closing", <ClosingStatement block={data.closing as V2ClosingBlock | undefined} r={r} />]
  ];
}

// Without `blockOrder` a layout shows its blocks in its own order. With it, only the listed
// blocks show, in the listed order. When the page lists its own related links, the
// "related" block shows those links instead of the layout's related tools.
function orderedBlocks(
  data: V2Data,
  r: V2Resolvers,
  blocks: PageBlock[],
  afterBlocks: Partial<Record<V2BlockId, ReactNode>> = {},
  beforeBlocks: Partial<Record<V2BlockId, ReactNode>> = {}
): ReactNode {
  const configuredOrder = list<V2BlockId>(data.blockOrder);
  const order = configuredOrder.length
    ? [...configuredOrder, "always" as const]
    : blocks.map(([id]) => id);
  const relatedLinks = list<{ label: string; href: string; description?: string }>(data.relatedLinks);
  const render = (id: V2BlockId | "always") => <Fragment key={id}>
    {id === "always" ? null : beforeBlocks[id]}
    {id === "related" && relatedLinks.length
      ? <RelatedLinksSection compact={data.relatedCompact === true} eyebrow={text(data.relatedEyebrow) || undefined} lead={text(data.relatedLead) || undefined} links={relatedLinks} r={r} title={text(data.relatedH2) || "Related Pages"} />
      : blocks.filter(([blockId]) => blockId === id).map(([, node], index) => <Fragment key={index}>{node}</Fragment>)}
    {id === "always" ? null : afterBlocks[id]}
  </Fragment>;
  return order.map(render);
}

function splitPhotoHubExamples(examples: V2Examples | undefined) {
  if (!examples) return { fresh: [], gallery: undefined as V2Examples | undefined };
  const fresh: { label: string; image: V2Image }[] = [];
  const galleryItems: V2Examples["groups"][number]["items"] = [];
  for (const group of examples.groups) {
    const [first, ...rest] = group.items;
    if (first?.image) fresh.push({ label: group.label, image: first.image });
    galleryItems.push(...rest);
  }
  return {
    fresh,
    gallery: galleryItems.length ? { ...examples, groups: [{ label: "", items: galleryItems }] } : undefined
  };
}

// The home examples are a list of flows. Until a page's data has been refreshed it can still hold the
// older layout (one smartwatch flow and one water bottle flow); show that the same way meanwhile.
function homeExampleFlows(examples: unknown): V2Flow[] {
  const value = (examples ?? {}) as { flows?: unknown; image?: V2Image; output?: V2Image; versions?: V2Image[]; bottle?: V2Image; bottleAd?: V2Image };
  if (Array.isArray(value.flows)) return value.flows as V2Flow[];
  const flows: V2Flow[] = [];
  if (value.image && value.output) {
    flows.push({ t: "Smartwatch", d: "Product photo, then a vertical video ad, then three different openings to test.", steps: [
      { label: "Your product", image: value.image }, { label: "Video ad", image: value.output },
      ...list<V2Image>(value.versions).map((image, index) => ({ label: `Version ${"ABC"[index]}`, image, tall: true }))] });
  }
  if (value.bottle && value.bottleAd) {
    flows.push({ t: "Water bottle", d: "Lifestyle photo for the product page, then a feed ad for social.", steps: [{ label: "Lifestyle photo", image: value.bottle }, { label: "Feed ad", image: value.bottleAd }] });
  }
  return flows;
}

function HomePage({ data, r }: Props) {
  const redesign = (data as unknown as { homeRedesign?: HomeRedesignData }).homeRedesign;
  if (redesign?.version === 1) return <HomeRedesign data={data} redesign={redesign} r={r} />;
  const experience = data.homeExperience as HomeExperienceData | undefined;
  if (experience) r = { ...r, copy: experience.labels };
  // Optional presentation schema activates after the separately deployed LivePage fields arrive.
  const relocate = experience?.blocks.find(block => block.after === "audience")?.presentation?.contentLayout === "benefits-workflow" && data.brandToolsDemo !== undefined;
  const benefitItems = list<HomeBrandTool>(data.benefits);
  const workflow = list<V2MoreSection>(data.more_sections)[0];
  const toolsDemo = data.brandToolsDemo as HomeBrandToolsDemo | undefined;
  if (relocate && (
    benefitItems.length !== 6 ||
    benefitItems.some((item) => !item.id || !item.img || !item.href || !item.cta || !item.t || !item.d) ||
    !text(data.benefitsEyebrow) || !text(data.benefitsH2) || !text(data.benefitsLead) ||
    (toolsDemo?.version !== 2 && toolsDemo?.version !== 3) || !toolsDemo.labels.promptValue || !toolsDemo.product || !toolsDemo.presenter || toolsDemo.actors.length !== 5 || toolsDemo.shots.length !== 3 ||
    workflow?.items.length !== 6
  )) {
    throw new Error("The homepage tool directory requires six complete tool cards and the six-step workflow");
  }
  const campaign: HomeCampaignSections | undefined = relocate ? { workflow } : undefined;
  const additions = experience ? Object.fromEntries(HOME_EXPERIENCE_KINDS.map((after) => [
    after,
    relocate && (after === "audience" || after === "reviews") ? null : <HomeExperienceSection after={after} campaign={campaign} experience={experience} key={after} r={r} />
  ])) : {};
  // Offer band under the hero area; the component renders null without page data.
  const promoStrip = <AidreamcapesV2PromoStrip promo={data.promoStrip} r={r} />;
  const beforeBlocks = relocate && experience
    ? { features: <><HomeExperienceSection after="audience" campaign={campaign} experience={experience} r={r} /><HomeExperienceSection after="reviews" experience={experience} r={r} /></> }
    : {};
  const hero = data.hero as { videoHref: string; photoHref: string };
  const visual = data.visual as V2Visual | undefined;
  const make = data.make as { title: string; lead: string; video: V2Tool[]; photo: V2Tool[] };
  const ugc = data.ugc as { eyebrow?: string; title?: string; paras?: string[]; formats?: V2Item[]; composer?: HomeComposerData } | undefined;
  const audience = data.audience as { title?: string; lead?: string; items?: V2Item[] } | undefined;
  const relatedGroups = list<{ title: string; links: { label: string; href: string }[] }>(data.relatedGroups);
  const sellerScenarios = data.sellerScenarios as V2SellerScenarioBlock | undefined;
  return <div className={`home-v2${experience ? " home-v4" : ""}`}>
    {orderedBlocks(data, r, [
    ["hero",
      <section className="hero hero-center">
        <div className="wrap">
          <div className="hero-copy">
            <div className="eyebrow hero-kicker">
              <span>{data.eyebrow}</span>
              <AudienceTag labels={r.copy} />
            </div>
            <h1>{data.h1}</h1>
            <p className="lead">{data.lead}</p>
            <AidreamcapesV2HeroOfferBadge promo={data.promoStrip} r={r} />
          </div>
          <div className="hero-ctas">
            <WorkspaceEntryLink className="btn btn-grad" href={r.href(hero.videoHref)}>{copyLabel(r, "Make my video →")}</WorkspaceEntryLink>
            <WorkspaceEntryLink className="btn btn-ghost" href={r.href(hero.photoHref)}>{copyLabel(r, "Make my photos →")}</WorkspaceEntryLink>
          </div>
          <StartNote note={text(data.startNote)} r={r} />
        </div>
      </section>],
    ["strip", visual ? <VisualStrip includeOverview visual={visual} r={r} /> : null],
    ["definition", visual && ugc?.title ? (
        <Section id="home-ai-ugc" eyebrow={ugc.eyebrow ?? "AI UGC ads"} title={ugc.title}>
          <Intro paras={list<string>(ugc.paras)} r={r} />
          <HomeComposer data={ugc.composer} r={r} />
          {list<V2Item>(ugc.formats).length ? <div style={{ marginTop: 22 }}><Boxes className="ideas" items={list<V2Item>(ugc.formats)} numbered /></div> : null}
        </Section>
      ) : null],
    ["picker", visual ? <VisualPicker hideDuration maxCards={20} sectionId="home-product-scenes" pageId={data.id} sourcePage={pickerSourcePage(data)} visual={visual} r={r} /> : null],
    ["steps", visual ? <VisualSteps sectionId="home-product-image-steps" eyebrow={text(data.stepsEyebrow) || undefined} actions={experience?.blocks.find((block) => block.after === "hero")?.actions} buttonLabel={text((data.maker as V2Maker | undefined)?.cta) || "Make my video"} stepsH2={text(data.stepsH2)} stepsLead={text(data.stepsLead)} visual={visual} r={r} /> : null],
    ["benefits", campaign && toolsDemo ? <HomeBrandTools items={benefitItems} demo={toolsDemo} header={{ eyebrow: text(data.benefitsEyebrow), title: text(data.benefitsH2), lead: text(data.benefitsLead) }} r={r} /> : <BenefitsSection data={data} fallbackTitle="Everything you need to scale your brand" r={r} />],
    ["features", <MoreSections numbered r={r} sections={campaign ? list<V2MoreSection>(data.more_sections).slice(1) : data.more_sections as never} />],
    ["audience", audience?.title ? <Section eyebrow={copyLabel(r, "For growing teams")} lead={audience.lead ?? ""} title={audience.title}>{list<V2Item>(audience.items).some((item) => item.teamIcon) ? <TeamCards items={list<V2Item>(audience.items)} r={r} /> : <Boxes className="ideas" items={list<V2Item>(audience.items)} r={r} />}</Section> : null],
    ["tools",
      <section className="sec">
        <div className="wrap">
          <SecHead eyebrow="One workflow" lead={make.lead} title={make.title} />
          <div className="make">
            <MakeToolGroup allHref="/ai-video-generation" allLabel="All video tools" guide={{ description: "Ready-made ideas for unboxing, before-and-after, beauty and more.", href: "/templates", label: "Browse video templates", secondaryHref: "/ai-video-generation", secondaryLabel: "All video tools", title: "Start from a template" }} r={r} subtitle="For TikTok, Reels, Shorts and your product page" title="Video" tools={make.video} />
            <MakeToolGroup allHref="/ai-image-generation" allLabel="All photo tools" r={r} subtitle="For Amazon, Shopify and social ads" title="Photo" tools={make.photo} />
          </div>
        </div>
      </section>],
    ["related", <RelatedGroupsSection groups={relatedGroups} r={r} />],
    ["compare",
      <Section eyebrow={copyLabel(r, "Why stores switch")} title={text(data.compareH2) || "A faster way to keep testing new ads"}>
        <div className="cmp-wrap">
          <table className="cmp">
            <thead><tr><th scope="col"><span className="sr-only">{copyLabel(r, "Topic")}</span></th><th scope="col">{copyLabel(r, "Photoshoot or creator")}</th><th scope="col">{BRAND_NAME}</th></tr></thead>
            <tbody>{list<string[]>(data.compare).map((row) => <tr key={row[0]}><td>{row[0]}</td><td>{row[1]}</td><td>{row[2]}</td></tr>)}</tbody>
          </table>
        </div>
      </Section>],
    ["seller_scenarios", sellerScenarios ? <SellerScenarioSection scenarios={sellerScenarios} r={r} /> : null],
    ["pricing", <>{promoStrip}<AidreamcapesV2PricingSection r={r} /></>],
    ...pageOwnBlocks(data, r),
    ["faq", <Faq items={data.faq} title={visual?.titles?.faq?.h2 ?? "Questions before you start"} r={r} />],
    ["cta", <CtaBand href="/app/create" lead={ctaLead(data, "Upload a photo, pick a template and get a video ad or store-ready photos.")} r={r} title={ctaTitle(data, "Your next ad starts with one product photo")} />],
    ["always", <><AidreamcapesV2HeroTabs />{experience ? <HomeExperienceBehavior /> : null}{experience?.blocks.some((block) => block.after === "features" && block.presentation?.workspaceFlow) ? <HomeWorkspaceFlowBehavior /> : null}{ugc?.composer ? <HomeComposerBehavior /> : null}</>]
  ], { ...additions, hero: additions.hero }, beforeBlocks)}
  </div>;
}

// Each step of a flow shares the row by the shape of its picture, so every step ends up the same height and the row fits its box.
const flowAspect = (step: V2Flow["steps"][number]) => (step.tall ? 9 / 16 : (step.image.width ?? 4) / (step.image.height ?? 3)).toFixed(3);

// A link to the full start-to-finish examples under a page's own examples.
function MoreExamples({ r }: { r: V2Resolvers }) {
  return <p className="meta-line" style={{ marginTop: 18 }}><WorkspaceEntryLink href={r.href("/inspiration")}>See start-to-finish product examples →</WorkspaceEntryLink></p>;
}

function Flows({ flows, r, filterChips }: { flows: V2Flow[]; r: V2Resolvers; filterChips?: { id: string; label: string }[] }) {
  const indexesFor = (flow: V2Flow) => (filterChips ?? []).map((chip, index) => ({ chip, index: index + 1 }))
    .filter(({ chip }) => flow.filterTags?.includes(chip.id))
    .map(({ index }) => index);
  return (
    <div className={`ex${filterChips?.length ? " v-filter-grid" : ""}`}>
      {flows.map((flow) => (
        <div className={`exrow${filterChips?.length ? " v-filter-card" : ""}`} data-filter-indexes={filterChips?.length ? indexesFor(flow).join(" ") : undefined} key={flow.t}>
          <div className="meta"><h3>{flow.t}</h3><p><RichText r={r} text={flow.d} /></p>{flow.cta ? <WorkspaceEntryLink className="flow-cta" href={r.href(flow.cta.href)}>{flow.cta.label} →</WorkspaceEntryLink> : null}</div>
          <div className="flow">
            {flow.steps.map((step, index) => (
              <Fragment key={`${step.label}-${index}`}>
                {index > 0 ? <div aria-hidden="true" className="fsep">›</div> : null}
                <div className="fcell" style={{ "--a": flowAspect(step) } as CSSProperties}><figure><Img className={step.tall ? "v916" : undefined} fallbackAlt={normalizeStepLabel(step.label)} image={step.image} r={r} /></figure><small>{normalizeStepLabel(step.label)}</small></div>
              </Fragment>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

// Video types read best as one row: groups of single examples flatten side by
// side with the group name as the card title, while multi-item groups (real
// galleries, e.g. the TikTok case studies) keep their own labelled section.
function oneRowWhenSingles(examples: V2Examples | undefined): V2Examples | undefined {
  if (!examples?.groups.length) return examples;
  if (examples.groups.every((group) => group.items?.length === 1)) {
    return { ...examples, groups: [{ label: "", items: examples.groups.map((group) => ({ ...group.items[0], title: group.label })) }] };
  }
  const singles = examples.groups.filter((group) => group.items?.length === 1);
  if (!singles.length) return examples;
  const multis = examples.groups.filter((group) => (group.items?.length ?? 0) > 1);
  return { ...examples, groups: [{ label: "", items: singles.map((group) => ({ ...group.items[0], title: group.label })) }, ...multis] };
}

function VideoHubPage({ data, r }: Props) {
  const visual = data.visual as V2Visual | undefined;
  // The owner retired the hub's video catalog: the overview now presents the
  // eight video tools and nothing else.
  const toolsOnly = data.toolsOnly === true;
  const maker = data.maker as V2Maker | undefined;
  const tools = list<V2Tool>(data.tools);
  const toolsEyebrow = text(data.toolsEyebrow) || "8 Core Video Tools";
  const toolsH2 = text(data.toolsH2) || "Pick the Video Tool You Need";
  const toolsLead = text(data.toolsLead) || undefined;
  const stepsCtaLabel = text(data.stepsCtaLabel) || maker?.cta || "Make my video";
  const faqCollapsible = data.faqCollapsible === true;
  const faqInitialVisible = numberField(data.faqInitialVisible, 6);
  const faqLead = text(data.faqLead) || undefined;
  const relatedGroups = list<{ title: string; links: { label: string; href: string }[] }>(data.relatedGroups);
  const sellerScenarios = data.sellerScenarios as V2SellerScenarioBlock | undefined;
  const hubGallery = data.hubGallery as ExampleGalleryState | undefined;
  const hubHeading = listingPageHeading(data.h1, (data.pickerPagination as { page?: number } | undefined)?.page);
  if (visual) return <>{orderedBlocks(data, r, [
    ["hero", <>
      <Crumbs items={data.breadcrumbs} r={r} />
      <PageHero eyebrow={data.eyebrow} lead={data.lead} right={<Collage cards={list<V2Card>(data.heroCards).filter((card) => !visual.picker.cards.some((pick) => pick.image.src === card.image.src))} r={r} />} title={hubHeading}>
        <Maker note={text(data.startNote)} maker={maker ?? { options: [], cta: "Make my video", href: text(data.appHref) }} r={r} />
      </PageHero>
    </>],
    ["strip", <VisualStrip visual={visual} r={r} />],
    ["definition", data.blockOrder && data.definition ? <DefinitionBlock definition={data.definition as V2Definition} r={r} /> : <Section eyebrow="About" title="What is an AI video generator?"><Intro paras={list<string>(data.intro)} r={r} /></Section>],
    ["picker", toolsOnly
      ? <VideoHubToolsSection eyebrow={toolsEyebrow} lead={toolsLead} r={r} title={toolsH2} tools={tools} />
      : <VisualPicker eyebrow="Choose a tool" paginateWith={pickerSourcePage(data) ?? "/ai-video-generation"} pageId={data.id} sourcePage={pickerSourcePage(data)} pagination={data.pickerPagination as V2PickerPagination | undefined} relatedGroups={relatedGroups} visual={visual} r={r} />],
    ["benefits", <BenefitsSection data={data} fallbackTitle="Reasons to use an AI video generator" r={r} />],
    ["steps", <VisualSteps buttonLabel={stepsCtaLabel} stepsH2={text(data.stepsH2)} stepsLead={text(data.stepsLead)} visual={visual} r={r} />],
    ["features", data.blockOrder ? <MoreSections r={r} sections={data.more_sections as never} /> : null],
    ["compare", data.blockOrder && data.compareTable ? <CompareTableBlock block={data.compareTable as V2CompareTable} r={r} /> : null],
    ["examples", toolsOnly ? null : <div className="vh-types"><ExampleGallery examples={oneRowWhenSingles(data.examples as V2Examples | undefined)} r={r} /></div>],
    ["seller_scenarios", sellerScenarios ? <SellerScenarioSection scenarios={sellerScenarios} r={r} /> : null],
    ...pageOwnBlocks(data, r, { videoHub: true }),
    ["faq", <Faq collapsible={faqCollapsible} guideLink={faqGuideLink(data.guideLink)} initialVisible={faqInitialVisible} items={data.faq} lead={faqLead} title="Questions About AI Video" r={r} />],
    ["cta", <CtaBand href={text(data.appHref)} lead={ctaLead(data, "Upload a product photo and see the cost before you start.")} r={r} title={ctaTitle(data, "Make your first video today")} />],
    ["always", <><AidreamcapesV2VideoHubBehavior /><VideoHubSpecModal r={r} tools={tools} /></>]
  ], {
    // The picker grid above is the hub's only video catalog display (the
    // owner retired the separate full-catalog gallery module); the row can
    // still retire the picker's source grid (hideHubGallery) without touching
    // other storefronts that share this layout.
    picker: hubGallery && !data.hideHubGallery ? <ExampleGallerySection gallery={hubGallery} r={r} eyebrow="All video examples" title="Browse every video example" pageParam="galleryPage" /> : null
  })}</>;
  return (
    <>
      <Crumbs items={data.breadcrumbs} r={r} />
      <PageHero eyebrow={data.eyebrow} lead={data.lead} right={<Collage cards={list<V2Card>(data.heroCards)} r={r} />} title={hubHeading}>
        <Maker note={text(data.startNote)} maker={{ options: [["Size", "9:16 · TikTok & Reels"], ["Length", "15 seconds"]], cta: "Make my video", href: text(data.appHref) }} r={r} />
      </PageHero>
      <Section eyebrow="About" title="Short videos from your product photos"><Intro paras={list<string>(data.intro)} r={r} /></Section>
      <EnrichmentOverview r={r} sections={data.overview as never} />
      <Section eyebrow="Video tools" title="Pick the video you need"><ToolRow r={r} tools={list<V2Tool>(data.tools)} /></Section>
      <EnrichmentBlockSection block={data.toolChooser as never} eyebrow="Choose a tool" r={r} />
      <BenefitsSection data={data} fallbackTitle={`Why stores make videos with ${BRAND_NAME}`} r={r} />
      <EnrichmentBlockSection block={data.compare as never} eyebrow="Compare your options" r={r} />
      <Section eyebrow="How it works" lead={text(data.stepsLead)} title={stepsTitle(data, undefined)}><Steps items={list<V2Item>(data.steps)} /></Section>
      <MoreSections r={r} sections={data.more_sections as never} />
      <EnrichmentBlockSection block={data.inputGuide as never} eyebrow="Before you start" r={r} />
      <EnrichmentBlockSection block={data.scenePromptExamples as never} eyebrow="Scene examples" r={r} />
      <EnrichmentBlockSection block={data.results as never} eyebrow="Your result" r={r} />
      <EnrichmentBlockSection block={data.troubleshooting as never} eyebrow="Adjust a result" r={r} />
      <EnrichmentBlockSection block={data.sceneRecipes as never} eyebrow="Ideas" r={r} />
      <FitSection block={data.fit as never} r={r} />
      <EnrichmentBlockSection block={data.afterDownload as never} eyebrow="After download" r={r} />
      <Section eyebrow="Video templates" title="Ready-made video ideas"><TemplateGrid cards={list<V2Card>(data.cards)} r={r} /></Section>
      <ExampleGallery examples={data.examples as V2Examples | undefined} r={r} />
      {sellerScenarios ? <SellerScenarioSection scenarios={sellerScenarios} r={r} /> : null}
      <Faq guideLink={faqGuideLink(data.guideLink)} items={data.faq} title="Questions About AI Video" r={r} />
      <CtaBand href={text(data.appHref)} lead={ctaLead(data, "Upload a product photo and see the cost before you start.")} r={r} title={ctaTitle(data, "Make your first video today")} />
    </>
  );
}

function ToolPage({ data, r }: Props) {
  const hero = data.hero as { single?: V2Image; cards?: V2Card[] };
  const heroMedia = data.heroMedia as V2HeroMedia | undefined;
  const gallery = data.gallery as { images: V2Image[] } | undefined;
  const pairs = list<{ before: V2Image; after: V2Image }>(data.pairs);
  const maker = data.maker as V2Maker;
  const visual = data.visual as V2Visual | undefined;
  const heroModes = data.heroModes as V2HeroMode[] | undefined;
  const relatedGroups = list<{ title: string; links: { label: string; href: string }[] }>(data.relatedGroups);
  const relatedLinks = list<{ label: string; href: string }>(data.relatedLinks);
  const video = data.group === "video";
  const photoHub = data.id === "photo-hub";
  const hideToolVideos = AIDREAMCAPES_HIDE_TOOL_VIDEO_IDS.has(data.id);
  const actorScenePicker = data.actorScenePicker as V2ActorScenePicker | undefined;
  const sellerScenarios = data.sellerScenarios as V2SellerScenarioBlock | undefined;
  const photoExamples = photoHub ? splitPhotoHubExamples(data.examples as V2Examples | undefined) : undefined;
  if (visual) {
    const heroBlock = <>
      <Crumbs items={data.breadcrumbs} r={r} />
      <PageHero eyebrow={data.eyebrow} lead={data.lead} quick={<QuickStart href={maker.href} label={maker.cta} r={r} />} right={heroModes?.length ? <HeroModes modes={heroModes} r={r} /> : photoHub ? <Collage cards={hero.cards ?? []} r={r} /> : heroMedia ? <HeroMedia fallbackAlt={String(data.h1 ?? "")} media={heroMedia} r={r} /> : hero.single ? <Single fallbackAlt={String(data.h1 ?? "")} image={hero.single} r={r} /> : <Collage cards={hero.cards ?? []} r={r} />} title={data.h1}>
        <Maker note={text(data.startNote)} maker={maker} r={r} />
        {actorScenePicker ? <ActorScenePanel pageId={data.id} picker={actorScenePicker} r={r} /> : null}
      </PageHero>
    </>;
    const definition: PageBlock = ["definition", data.definition ? <DefinitionBlock definition={data.definition as V2Definition} r={r} /> : null];
    const actorScript: PageBlock = ["always", actorScenePicker ? <AidreamcapesV2ActorScenePicker /> : null];
    const siblings: PageBlock = ["related", list<V2Tool>(data.siblings).length ? <Section eyebrow="Explore related tools" title="Explore related tools"><ToolRow r={r} tools={list<V2Tool>(data.siblings)} /></Section> : null];
    const scenarios: PageBlock = ["seller_scenarios", sellerScenarios ? <SellerScenarioSection scenarios={sellerScenarios} r={r} /> : null];
    const faq: PageBlock = ["faq", <Faq collapsible={data.faqCollapsible === true} guideLink={faqGuideLink(data.guideLink)} initialVisible={numberField(data.faqInitialVisible, 8)} items={data.faq} title={visual.titles?.faq?.h2 ?? `Questions about ${data.label}`} r={r} />];
    const tail: PageBlock[] = [
      ["related", <RelatedLinksSection lead={text(data.relatedLead) || undefined} links={relatedLinks} r={r} title={text(data.relatedH2) || "Related Pages"} />],
      ["cta", <CtaBand href={maker.href} lead={ctaLead(data, "Upload a product photo and see the cost before you start.")} r={r} title={ctaTitle(data, `Make your first ${video ? "video" : "photo"} today`)} />]
    ];
    if (photoHub) return <>{orderedBlocks(data, r, [
      ["hero", heroBlock], definition, actorScript,
      ["picker", <VisualFreshLook heading={visual.titles?.m3?.h2} lead={visual.titles?.m3?.lead} items={photoExamples?.fresh ?? []} button={visual.picker.button} href={maker.href} r={r} />],
      ["benefits", <BenefitsSection data={data} fallbackTitle={`Why stores use ${data.label}`} r={r} />],
      ["steps", <VisualSteps buttonLabel={maker.cta} stepsH2={text(data.stepsH2)} stepsLead={text(data.stepsLead)} visual={visual} r={r} />],
      ["examples", <ExampleGallery examples={photoExamples?.gallery} r={r} />],
      ["related", <RelatedGroupsSection groups={relatedGroups} r={r} />],
      scenarios, ...pageOwnBlocks(data, r), faq, siblings, ...tail
    ])}</>;
    return <>{orderedBlocks(data, r, [
      ["hero", heroBlock], definition, actorScript,
      ["picker", hideToolVideos ? null : <VisualPicker paginateWith={pickerSourcePage(data)} pageId={data.id} sourcePage={pickerSourcePage(data)} pagination={data.pickerPagination as V2PickerPagination | undefined} visual={visual} r={r} />],
      ["strip", <VisualStrip visual={visual} r={r} />],
      ["examples", gallery?.images.length ? <Section eyebrow="Examples" title={visual.titles?.gallery?.h2 ?? `What ${data.label} looks like`}><Gallery images={gallery.images} r={r} />{pairs.length ? null : <MoreExamples r={r} />}</Section> : null],
      ["examples", pairs.length ? <Section eyebrow="Before and after" title={visual.titles?.beforeAfter?.h2 ?? "Your photo, then the result"}><PairGrid pairs={pairs} r={r} /><MoreExamples r={r} /></Section> : null],
      ["strip", <VisualOverview visual={visual} r={r} />],
      ["benefits", <BenefitsSection data={data} fallbackTitle={`Why stores use ${data.label}`} r={r} />],
      ["compare", data.compareTable ? <CompareTableBlock block={data.compareTable as V2CompareTable} r={r} /> : null],
      ["steps", <VisualSteps buttonLabel={maker.cta} stepsH2={text(data.stepsH2)} stepsLead={text(data.stepsLead)} visual={visual} r={r} />],
      ["features", <MoreSections r={r} sections={data.more_sections as never} />],
      ["sizes", <VisualSizes visual={visual} r={r} />],
      ["input", <VisualInput visual={visual} r={r} />],
      ["outputs", <VisualOutputs visual={visual} r={r} />],
      ["uses", <VisualUses visual={visual} r={r} />],
      ["ad_formats", data.adFormats ? <CatalogCardsSection block={data.adFormats as V2CategoryCardsBlock} r={r} /> : null],
      ["demo_gallery", data.demoGallery ? <CatalogCardsSection block={data.demoGallery as V2CategoryCardsBlock} r={r} /> : null],
      ["after", <VisualAfter visual={visual} r={r} />],
      ["limitations", <VisualLimitations visual={visual} />],
      ["examples", hideToolVideos ? null : <ExampleGallery examples={data.examples as V2Examples | undefined} lead={visual.titles?.examples?.lead} r={r} title={visual.titles?.examples?.h2} />],
      siblings, scenarios, ...pageOwnBlocks(data, r), faq, ...tail
    ])}</>;
  }
  return (
    <>
      <Crumbs items={data.breadcrumbs} r={r} />
      <PageHero eyebrow={data.eyebrow} lead={data.lead} quick={<QuickStart href={maker.href} label={maker.cta} r={r} />} right={heroModes?.length ? <HeroModes modes={heroModes} r={r} /> : heroMedia ? <HeroMedia fallbackAlt={String(data.h1 ?? "")} media={heroMedia} r={r} /> : hero.single ? <Single fallbackAlt={String(data.h1 ?? "")} image={hero.single} r={r} /> : <Collage cards={hero.cards ?? []} r={r} />} title={data.h1}>
        <Maker note={text(data.startNote)} maker={maker} r={r} />
        {actorScenePicker ? <ActorScenePanel pageId={data.id} picker={actorScenePicker} r={r} /> : null}
      </PageHero>
      {data.definition ? <DefinitionBlock definition={data.definition as V2Definition} r={r} /> : null}
      {actorScenePicker ? <AidreamcapesV2ActorScenePicker /> : null}
      {gallery?.images.length ? <Section eyebrow="Examples" title={`What ${data.label} looks like`}><Gallery images={gallery.images} r={r} />{pairs.length ? null : <MoreExamples r={r} />}</Section> : null}
      {pairs.length ? <Section eyebrow="Before and after" title="Your photo, then the result"><PairGrid pairs={pairs} r={r} /><MoreExamples r={r} /></Section> : null}
      <Section eyebrow="What it is" title={`What ${data.label} can do for your store`}><Intro paras={list<string>(data.intro)} r={r} /></Section>
      <EnrichmentOverview r={r} sections={data.overview as never} />
      <BenefitsSection data={data} fallbackTitle={`Why stores use ${data.label}`} r={r} />
      <EnrichmentBlockSection block={data.compare as never} eyebrow="Compare your options" r={r} />
      <Section eyebrow="How it works" lead={text(data.stepsLead)} title={stepsTitle(data, undefined)}>
        <Steps items={list<V2Item>(data.steps)} />
        <div style={{ marginTop: 20 }}><Specs r={r} rows={list<V2SpecRow>(data.specs)} /></div>
      </Section>
      <MoreSections r={r} sections={data.more_sections as never} />
      <EnrichmentBlockSection block={data.inputGuide as never} eyebrow="Before you start" r={r} />
      <EnrichmentBlockSection block={data.results as never} eyebrow="Your result" r={r} />
      {list<V2Item>(data.uses).length ? <Section eyebrow="Where to use it" title="Where it works best"><Boxes className="ideas" items={list<V2Item>(data.uses)} r={r} /></Section> : null}
      <EnrichmentBlockSection block={data.sceneRecipes as never} eyebrow="Ideas" r={r} />
      <FitSection block={data.fit as never} r={r} />
      {list<V2Tool>(data.photoTools).length ? <Section eyebrow="Photo tools" title="All photo tools"><ToolRow r={r} tools={list<V2Tool>(data.photoTools)} /></Section> : null}
      {list<V2Card>(data.templates).length ? (
        <Section eyebrow="Templates" lead="Pick one, add your product photo and get the same look." title={`Templates for ${data.label}`}>
          <TemplateGrid cards={list<V2Card>(data.templates)} r={r} />
        </Section>
      ) : null}
      {hideToolVideos ? null : <ExampleGallery examples={data.examples as V2Examples | undefined} r={r} />}
      <EnrichmentBlockSection block={data.afterDownload as never} eyebrow="After download" r={r} />
      {sellerScenarios ? <SellerScenarioSection scenarios={sellerScenarios} r={r} /> : null}
      <Faq guideLink={faqGuideLink(data.guideLink)} items={data.faq} title={`Questions about ${data.label}`} r={r} />
      {list<V2Tool>(data.siblings).length ? <Section eyebrow="Explore related tools" title="Explore related tools"><ToolRow r={r} tools={list<V2Tool>(data.siblings)} /></Section> : null}
      <RelatedLinksSection links={relatedLinks} r={r} />
      <CtaBand href={maker.href} lead={ctaLead(data, "Upload a product photo and see the cost before you start.")} r={r} title={ctaTitle(data, `Make your first ${video ? "video" : "photo"} today`)} />
    </>
  );
}

function TemplatePage({ data, r }: Props) {
  const maker = data.maker as V2Maker;
  const heroMedia = data.heroMedia as V2HeroMedia | undefined;
  const gallery = data.gallery as { images: V2Image[] } | undefined;
  const visual = data.visual as V2Visual | undefined;
  const relatedLinks = list<{ label: string; href: string }>(data.relatedLinks);
  if (visual) return <>{orderedBlocks(data, r, [
    ["hero", <>
      <Crumbs items={data.breadcrumbs} r={r} />
      <PageHero eyebrow={data.eyebrow} lead={data.lead} quick={<QuickStart href={maker.href} label={maker.cta} r={r} />} right={heroMedia && (heroMedia.kind === "video" || heroMedia.kind === "loop") ? <HeroMedia fallbackAlt={String(data.h1 ?? "")} media={heroMedia} r={r} /> : undefined} title={data.h1}>
        <Maker note={text(data.startNote)} maker={maker} r={r} />
        {text(data.tip) ? <div className="tip"><b>Tip:</b> {text(data.tip)}</div> : null}
      </PageHero>
    </>],
    ["definition", data.blockOrder && data.definition ? <DefinitionBlock definition={data.definition as V2Definition} r={r} /> : null],
    ["picker", <VisualPicker paginateWith={pickerSourcePage(data)} pageId={data.id} sourcePage={pickerSourcePage(data)} pagination={data.pickerPagination as V2PickerPagination | undefined} visual={visual} r={r} />],
    ["strip", <VisualStrip includeOverview visual={visual} r={r} />],
    ["benefits", <BenefitsSection data={data} fallbackTitle="Why sellers start from this template" r={r} />],
    ["steps", <VisualSteps buttonLabel={maker.cta} stepsH2={text(data.stepsH2)} stepsLead={text(data.stepsLead)} visual={visual} r={r} />],
    ["features", <MoreSections r={r} sections={data.more_sections as never} />],
    ["uses", <VisualUses visual={visual} r={r} />],
    ["input", <VisualInput visual={visual} r={r} />],
    ["outputs", <VisualOutputs visual={visual} r={r} />],
    ["after", <VisualAfter visual={visual} r={r} />],
    ["compare", data.blockOrder && data.compareTable ? <CompareTableBlock block={data.compareTable as V2CompareTable} r={r} /> : null],
    ["templates", list<V2Card>(data.more).length ? (
      <Section eyebrow="More templates" lead="Choose another everyday scene, then add your product photo." title={visual.titles?.templates?.h2 ?? "More creator-style photo templates"}>
        <TemplateGrid cards={list<V2Card>(data.more)} r={r} />
      </Section>
    ) : null],
    ["examples", <ExampleGallery examples={data.examples as V2Examples | undefined} lead={visual.titles?.examples?.lead} r={r} title={visual.titles?.examples?.h2} />],
    ...pageOwnBlocks(data, r),
    ["related", <RelatedLinksSection lead={text(data.relatedLead) || undefined} links={relatedLinks} r={r} title={text(data.relatedH2) || "Related Pages"} />],
    ["faq", <Faq items={data.faq} title={visual.titles?.faq?.h2 ?? "Questions about this template"} r={r} />],
    ["cta", <CtaBand href={maker.href} lead={ctaLead(data, "Upload one product photo. See the cost before you start.")} r={r} title={ctaTitle(data, `Try ${data.label} with your product`)} />]
  ])}</>;
  return (
    <>
      <Crumbs items={data.breadcrumbs} r={r} />
      <PageHero eyebrow={data.eyebrow} lead={data.lead} quick={<QuickStart href={maker.href} label={maker.cta} r={r} />} right={heroMedia ? <HeroMedia fallbackAlt={String(data.h1 ?? "")} media={heroMedia} r={r} /> : <Single fallbackAlt={String(data.h1 ?? "")} image={data.image as V2Image} r={r} />} title={data.h1}>
        <Maker note={text(data.startNote)} maker={maker} r={r} />
        {text(data.tip) ? <div className="tip"><b>Tip:</b> {text(data.tip)}</div> : null}
      </PageHero>
      {gallery?.images.length ? <Section eyebrow="Examples" title="What this template looks like"><Gallery images={gallery.images} r={r} /></Section> : null}
      <Section eyebrow="About this template" title="What you get">
        <Intro paras={list<string>(data.intro)} r={r} />
        <div style={{ marginTop: 20 }}><Specs r={r} rows={list<V2SpecRow>(data.specs)} /></div>
      </Section>
      <EnrichmentOverview r={r} sections={data.overview as never} />
      <FitSection block={data.fit as never} r={r} />
      <EnrichmentBlockSection block={data.inputGuide as never} eyebrow="Before you start" r={r} />
      <EnrichmentBlockSection block={data.results as never} eyebrow="Your result" r={r} />
      <BenefitsSection data={data} fallbackTitle="Why sellers start from this template" r={r} />
      <Section eyebrow="How it works" lead={text(data.stepsLead)} title={stepsTitle(data, undefined)}><Steps items={list<V2Item>(data.steps)} /></Section>
      <MoreSections r={r} sections={data.more_sections as never} />
      {list<V2Item>(data.ideas).length ? <Section eyebrow="Ideas" title="Ways to use it"><Boxes className="ideas" items={list<V2Item>(data.ideas)} r={r} /></Section> : null}
      <EnrichmentBlockSection block={data.sceneRecipes as never} eyebrow="Ideas" r={r} />
      <EnrichmentBlockSection block={data.afterDownload as never} eyebrow="After download" r={r} />
      {list<V2Card>(data.more).length ? <Section eyebrow="More templates" title="More like this"><TemplateGrid cards={list<V2Card>(data.more)} r={r} /></Section> : null}
      <ExampleGallery examples={data.examples as V2Examples | undefined} r={r} />
      <RelatedLinksSection links={relatedLinks} r={r} />
      <Faq items={data.faq} title="Questions about this template" r={r} />
      <CtaBand href={maker.href} lead={ctaLead(data, "Upload one product photo. See the cost before you start.")} r={r} title={ctaTitle(data, `Try ${data.label} with your product`)} />
    </>
  );
}

function CollectionPage({ data, r }: Props) {
  const kind = text(data.kind);
  const overview = kind === "industry" ? `What ${data.label} sellers need` : kind === "platform" ? `Making ads for ${data.label}` : `Getting ready for ${data.label}`;
  const cards = list<V2Card>(data.cards);
  const heroMedia = data.heroMedia as V2HeroMedia | undefined;
  const gallery = data.gallery as { images: V2Image[] } | undefined;
  const visual = data.visual as V2Visual | undefined;
  const visualMaker = data.maker as V2Maker | undefined;
  if (visual) return <>{orderedBlocks(data, r, [
    ["hero", <>
      <Crumbs items={data.breadcrumbs} r={r} />
      <PageHero eyebrow={data.eyebrow} lead={data.lead} quick={<QuickStart href={text(data.appHref)} label={visualMaker?.cta ?? "Get started"} r={r} />} right={heroMedia && (heroMedia.kind === "video" || heroMedia.kind === "loop") ? <HeroMedia fallbackAlt={String(data.h1 ?? "")} media={heroMedia} r={r} /> : undefined} title={data.h1}>
        <Maker note={text(data.startNote)} maker={visualMaker ?? { options: [], cta: "Get started", href: text(data.appHref) }} r={r} />
      </PageHero>
    </>],
    ["definition", data.blockOrder && data.definition ? <DefinitionBlock definition={data.definition as V2Definition} r={r} /> : null],
    ["strip", <VisualStrip includeOverview visual={visual} r={r} />],
    ["plan", kind === "occasion" && list<V2Item>(data.plan).length && visual.titles?.plan?.h2 ? <Section eyebrow="Plan your campaign" title={visual.titles.plan.h2}><Steps items={list<V2Item>(data.plan)} /></Section> : null],
    ["benefits", <BenefitsSection data={data} fallbackTitle={`Why ${data.label} sellers use ${BRAND_NAME}`} r={r} />],
    ["steps", <VisualSteps buttonLabel={visualMaker?.cta ?? "Get started"} stepsH2={text(data.stepsH2)} stepsLead={text(data.stepsLead)} visual={visual} r={r} />],
    ["features", <MoreSections r={r} sections={data.more_sections as never} />],
    ["picker", <VisualPicker paginateWith={pickerSourcePage(data)} pageId={data.id} sourcePage={pickerSourcePage(data)} pagination={data.pickerPagination as V2PickerPagination | undefined} visual={visual} r={r} />],
    ["uses", <VisualUses visual={visual} r={r} />],
    ["sizes", <VisualSizes visual={visual} r={r} />],
    ["input", <VisualInput visual={visual} r={r} />],
    ["outputs", <VisualOutputs visual={visual} r={r} />],
    ["after", <VisualAfter visual={visual} r={r} />],
    ["compare", data.blockOrder && data.compareTable ? <CompareTableBlock block={data.compareTable as V2CompareTable} r={r} /> : null],
    ["templates", cards.length ? (
      <Section eyebrow="Templates" lead={text(data.templatesLead) || `${cards.filter((card) => card.cardType !== "case").length} ready-made looks. Pick one and add your product.`} title={`${data.label} templates`}>
        <TemplateGrid cards={cards} r={r} />
      </Section>
    ) : null],
    ["examples", <ExampleGallery examples={data.examples as V2Examples | undefined} lead={visual.titles?.examples?.lead} r={r} title={visual.titles?.examples?.h2} />],
    ["tools", list<V2Tool>(data.tools).length ? <Section eyebrow="Tools" title="Tools that fit"><ToolRow r={r} tools={list<V2Tool>(data.tools)} /></Section> : null],
    ...pageOwnBlocks(data, r),
    ["faq", <Faq items={data.faq} title={visual.titles?.faq?.h2 ?? "Questions"} r={r} />],
    ["cta", <CtaBand href={text(data.appHref)} lead={ctaLead(data, "Upload a product photo and choose a look for your next campaign.")} r={r} title={ctaTitle(data, `Make ${data.label} content today`)} />]
  ])}</>;
  return (
    <>
      <Crumbs items={data.breadcrumbs} r={r} />
      <PageHero eyebrow={data.eyebrow} lead={data.lead} quick={<QuickStart href={text(data.appHref)} label="Get started" r={r} />} right={heroMedia ? <HeroMedia fallbackAlt={String(data.h1 ?? "")} media={heroMedia} r={r} /> : <Collage cards={list<V2Card>(data.heroCards)} r={r} />} title={data.h1}>
        <Maker note={text(data.startNote)} maker={{ options: [], cta: "Get started", href: text(data.appHref) }} r={r} />
      </PageHero>
      <Section eyebrow="Overview" title={overview}><Intro paras={list<string>(data.intro)} r={r} /></Section>
      <EnrichmentOverview r={r} sections={data.overview as never} />
      <FitSection block={data.fit as never} r={r} />
      {gallery?.images.length ? <Section eyebrow="Examples" title={`${data.label} examples`}><Gallery images={gallery.images} r={r} /><MoreExamples r={r} /></Section> : null}
      {list<[string, string]>(data.specs).length ? (
        <Section eyebrow="Sizes and formats" title={`What works on ${data.label}`}>
          <Specs r={r} rows={list<V2SpecRow>(data.specs)} />
          {list<string>(data.tips).length ? <ul className="prose check" style={{ marginTop: 18 }}>{list<string>(data.tips).map((tip) => <li key={tip}>{tip}</li>)}</ul> : null}
        </Section>
      ) : null}
      <BenefitsSection data={data} fallbackTitle={`Why ${data.label} sellers use ${BRAND_NAME}`} r={r} />
      {list<V2Item>(data.steps).length ? <Section eyebrow="How it works" lead={text(data.stepsLead)} title={stepsTitle(data, undefined)}><Steps items={list<V2Item>(data.steps)} /></Section> : null}
      <MoreSections r={r} sections={data.more_sections as never} />
      {list<V2Item>(data.plan).length ? <Section eyebrow="Plan ahead" title="How to prepare"><Steps items={list<V2Item>(data.plan)} /></Section> : null}
      <EnrichmentBlockSection block={data.inputGuide as never} eyebrow="Before you start" r={r} />
      <EnrichmentBlockSection block={data.results as never} eyebrow="Your result" r={r} />
      {list<V2Item>(data.ideas).length ? <Section eyebrow="Ideas" title="What to make"><Boxes className="ideas" items={list<V2Item>(data.ideas)} r={r} /></Section> : null}
      <EnrichmentBlockSection block={data.sceneRecipes as never} eyebrow="Ideas" r={r} />
      {cards.length ? (
        <Section eyebrow="Templates" lead={text(data.templatesLead) || `${cards.filter((card) => card.cardType !== "case").length} ready-made looks. Pick one and add your product.`} title={`${data.label} templates`}>
          <TemplateGrid cards={cards} r={r} />
        </Section>
      ) : null}
      <ExampleGallery examples={data.examples as V2Examples | undefined} r={r} />
      <Section eyebrow="Tools" title="Tools that fit"><ToolRow r={r} tools={list<V2Tool>(data.tools)} /></Section>
      <EnrichmentBlockSection block={data.afterDownload as never} eyebrow="After download" r={r} />
      <Faq items={data.faq} title="Questions" r={r} />
      <CtaBand href={text(data.appHref)} lead={ctaLead(data, "Upload a product photo and pick a template.")} r={r} title={ctaTitle(data, `Make ${data.label} content today`)} />
    </>
  );
}

// Hub copy stores its counts as tokens so a new card never leaves the page
// claiming an outdated number. `kind` on a card decides which set it belongs
// to; cards without a kind count as articles but not as tutorials.
function withArticleCounts(value: unknown, counts: { articles: number; tutorials: number }): string {
  return text(value)
    .replace(/\{articleCount\}/g, String(counts.articles))
    .replace(/\{tutorialCount\}/g, String(counts.tutorials));
}

function IndexPage({ data, r }: Props) {
  // Derived AI-actor directory pages carry their own kind and layout.
  if (data.id === "ai-actors") return <ActorDirectoryPage data={data} r={r} />;
  const actorKind = text(data.kind);
  if (actorKind === "ai-actors-scene-hub" || actorKind === "ai-actors-age-hub") return <ActorHubPage data={data} r={r} />;
  if (actorKind === "ai-actors-scene" || actorKind === "ai-actors-gender" || actorKind === "ai-actors-age") return <ActorCategoryPage data={data} r={r} />;
  if (actorKind === "ai-actors-detail") return <ActorDetailPage data={data} r={r} />;
  const cards = list<V2Card>(data.cards);
  const filters = data.filters as { types: [string, string][]; industries: [string, string][]; platforms: [string, string][] } | undefined;
  const items = list<{ label: string; href: string; text: string; image: V2Image; filterTags?: string[] }>(data.items);
  const articles = list<{
    title: string;
    summary: string;
    minutes: number;
    href: string;
    image?: V2Image;
    kind?: string;
    authorName?: string;
    authorHref?: string;
    publishedAt?: string;
    publishedLabel?: string;
  }>(data.articles);
  const authorCards = list<BlogAuthorCardView>(data.authors);
  const authorProfileValue = record(data.authorProfile);
  const authorProfile = text(authorProfileValue.name)
    ? (authorProfileValue as unknown as BlogAuthorHeroView)
    : undefined;
  const authorDirectory = record(data.authorDirectory);
  const directoryTitle = text(authorDirectory.title) || (authorProfile ? text(data.authorsHeading) || "Other authors" : "");
  const directoryLead = text(authorDirectory.lead);
  const articlesHeading = text(data.articlesHeading)
    || (data.id === "guides" ? "All Guides" : data.id === "blog" ? "All Articles" : "");
  const articleCounts = {
    articles: articles.length,
    tutorials: articles.filter((article) => article.kind === "tutorial").length
  };
  const hubCopy = (value: unknown) => withArticleCounts(value, articleCounts);
  const cta = data.cta as { title: string; lead: string; href: string } | undefined;
  const visual = data.visual as V2Visual | undefined;
  const filterRow = (label: string, key: string, options: [string, string][]) => (
    <div className="frow">
      <span className="fl">{label}</span>
      <button aria-pressed="true" className="chip" data-k={key} data-v="all" type="button">All</button>
      {options.map(([value, name]) => <button aria-pressed="false" className="chip" data-k={key} data-v={value} key={value} type="button">{name}</button>)}
    </div>
  );
  const indexCta: PageBlock = ["cta", cta?.href ? <CtaBand note={text(data.startNote)} href={cta.href} lead={cta.lead} r={r} title={cta.title} /> : null];
  if (visual) {
    const heroBlock: PageBlock = ["hero", <><Crumbs items={data.breadcrumbs} r={r} /><PageHero eyebrow={data.eyebrow} lead={data.lead} title={data.h1} /></>];
    const stepsBlock: PageBlock = ["steps", <VisualSteps buttonLabel={visual.steps?.mode === "photo" ? "Make my product photo" : "Make my video"} stepsH2={text(data.stepsH2)} stepsLead={text(data.stepsLead)} visual={visual} r={r} />];
    const faqBlock: PageBlock = ["faq", <Faq items={data.faq} title="Questions" r={r} />];
    if (data.id === "templates") return <>{orderedBlocks(data, r, [
      heroBlock,
      ["picker", <VisualPicker paginateWith={pickerSourcePage(data)} pageId={data.id} sourcePage={pickerSourcePage(data)} pagination={data.pickerPagination as V2PickerPagination | undefined} visual={visual} r={r} />],
      ["templates", cards.length ? <Section eyebrow="Template gallery" lead={text(data.galleryLead) || visual.titles?.m3?.lead} title={text(data.galleryH2) || (visual.titles?.m3?.h2 ?? "Pick a product ad template for your next campaign")}>
        <TemplateGrid cards={cards} r={r} />
      </Section> : null],
      stepsBlock,
      ["benefits", data.blockOrder ? <BenefitsSection data={data} fallbackTitle="Why sellers make content here" r={r} /> : null],
      ["features", data.blockOrder ? <MoreSections r={r} sections={data.more_sections as never} /> : null],
      ...pageOwnBlocks(data, r),
      faqBlock, indexCta
    ])}</>;
    return <>{orderedBlocks(data, r, [
      heroBlock,
      ["strip", <VisualStrip includeOverview visual={visual} r={r} />],
      ["benefits", <BenefitsSection data={data} fallbackTitle="Why sellers make content here" r={r} />],
      stepsBlock,
      ["features", <MoreSections r={r} sections={data.more_sections as never} />],
      ["templates", cards.length ? <VisualDirectoryFilter eyebrow="Browse templates" pageId={data.id} visual={visual}>
        <TemplateGrid cards={cards} filterChips={visual.picker.chips} r={r} />
      </VisualDirectoryFilter> : null],
      ["directory", items.length ? <VisualDirectoryFilter allHref={presetSourcePage(data.breadcrumbs.at(-1)?.href)} eyebrow={data.id === "platforms" ? "Browse platforms" : "Browse industries"} pageId={data.id} quickLinks={items.map((item) => ({ label: directoryItemLabel(item), href: r.href(item.href) }))} visual={visual}>
        <div className="cardlist v-filter-grid">
          {items.map((item) => {
            const indexes = visual.picker.chips.map((chip, index) => ({ chip, index: index + 1 })).filter(({ chip }) => (item.filterTags ?? []).includes(chip.id)).map(({ index }) => index);
            return <article className="cardlist-card v-filter-card" data-filter-indexes={indexes.join(" ")} key={item.href}>
              <Img fallbackAlt={item.label} image={item.image} r={r} />
              <div><b><WorkspaceEntryLink className="card-title" href={r.href(item.href)}>{item.label}</WorkspaceEntryLink></b><span>{item.text}</span></div>
            </article>;
          })}
        </div>
      </VisualDirectoryFilter> : null],
      ["uses", list<V2Item>(data.features).length ? <Section eyebrow="What you can do" title="What the industry pages help you make">
        <Boxes items={list<V2Item>(data.features)} r={r} />
      </Section> : null],
      ["sizes", data.directorySpecs ? <DirectorySpecs specs={data.directorySpecs as never} /> : null],
      ["examples", list<V2DirectoryScene>(data.directoryScenes).length ? <DirectoryScenes items={list<V2DirectoryScene>(data.directoryScenes)} r={r} /> : null],
      ["related", <TextSections r={r} sections={list<V2TextSection>(data.textSections)} />],
      ...pageOwnBlocks(data, r),
      faqBlock, indexCta
    ])}</>;
  }
  return (
    <>
      <BlogIndexStyles />
      <Crumbs items={data.breadcrumbs} r={r} />
      {authorProfile ? (
        <BlogAuthorHero profile={authorProfile} title={data.h1} r={r} />
      ) : (
        <>
          <PageHero eyebrow={hubCopy(data.eyebrow)} lead={hubCopy(data.lead)} title={data.h1} />
          <section style={{ paddingBottom: 30 }}><div className="wrap"><Intro paras={list<string>(data.intro).map(hubCopy)} r={r} /></div></section>
          <BenefitsSection data={data} fallbackTitle="Why sellers make content here" r={r} />
          {list<V2Item>(data.steps).length ? <Section eyebrow="How it works" lead={text(data.stepsLead)} title={stepsTitle(data, undefined)}><Steps items={list<V2Item>(data.steps)} /></Section> : null}
          <MoreSections r={r} sections={data.more_sections as never} />
        </>
      )}
      {cards.length && filters ? (
        <section style={{ paddingBottom: 88 }}>
          <div className="wrap">
            <h2>All templates</h2>
            <div className="filters" id="adc2-tpl-filters">
              {filterRow("Type", "type", filters.types)}
              {filterRow("Industry", "ind", filters.industries)}
              {filterRow("Platform", "plat", filters.platforms)}
              <div className="tcount" id="adc2-tpl-count">Showing {cards.length} of {cards.length} templates</div>
            </div>
            <TemplateGrid cards={cards} id="adc2-tpl-grid" r={r} />
            <p className="empty" hidden id="adc2-tpl-empty">No templates match these filters yet. Try another industry or platform.</p>
          </div>
          <AidreamcapesV2TemplateFilters />
        </section>
      ) : null}
      {items.length ? (
        <section style={{ paddingBottom: 88 }}>
          <div className="wrap cardlist">
            {items.map((item) => (
              <article className="cardlist-card" key={item.href}>
                <Img image={item.image} r={r} />
                <div><b><WorkspaceEntryLink className="card-title" href={r.href(item.href)}>{item.label}</WorkspaceEntryLink></b><span>{item.text}</span></div>
              </article>
            ))}
          </div>
        </section>
      ) : null}
      {authorCards.length ? (
        <BlogAuthorDirectory
          authors={authorCards}
          excludeSlug={authorProfile?.slug}
          lead={directoryLead}
          r={r}
          title={directoryTitle}
        />
      ) : null}
      {articles.length ? (
        <section style={{ paddingBottom: 88 }}>
          <div className="wrap articles">
            {articlesHeading ? <h2>{articlesHeading}</h2> : null}
            {articles.map((article) => (
              <WorkspaceEntryLink className="art" href={r.href(article.href)} key={article.href}>
                {article.image
                  ? <Img fallbackAlt={article.title} image={article.image} r={r} />
                  : <div aria-hidden="true" className="art-noimg" />}
                <div>
                  <div className="art-meta">
                    <span>{article.minutes} min read</span>
                    {article.publishedLabel ? (
                      <>
                        <span aria-hidden="true">/</span>
                        <time dateTime={article.publishedAt}>{article.publishedLabel}</time>
                      </>
                    ) : null}
                  </div>
                  <h3>{article.title}</h3>
                  <p>{article.summary}</p>
                  {article.authorName ? <span className="art-author">By {article.authorName}</span> : null}
                </div>
              </WorkspaceEntryLink>
            ))}
          </div>
        </section>
      ) : null}
      <ReviewWall block={data.reviews as V2ReviewBlock | undefined} r={r} />
      {list<{ label: string; href: string }>(data.relatedLinks).length ? <RelatedLinksSection lead={text(data.relatedLead) || undefined} links={list<{ label: string; href: string }>(data.relatedLinks)} r={r} title={text(data.relatedH2) || "Related Pages"} /> : null}
      <Faq items={data.faq} title="Questions" r={r} />
      {cta?.href ? <CtaBand note={text(data.startNote)} href={cta.href} lead={cta.lead} r={r} title={cta.title} /> : null}
    </>
  );
}

type V2ActorScene = { lookId?: string; id?: string; label?: string; scene?: string; image?: V2Image; isDefault?: boolean; order?: number };
type V2ActorCard = { id: string; name: string; style: string; scene: string; age: string; gender: string; use: string; category: string; image: V2Image; href: string; scenes?: V2ActorScene[]; goodAt?: string[]; bio?: string };
type V2ActorDetail = V2ActorCard & { talent: string; line: string };
const actorWorkspaceEntry = (actor: Pick<V2ActorCard, "id">, lookId?: string) => ({ view: "actors" as const, query: { actor: actor.id, ...(lookId ? { actorLook: lookId } : {}) }, expires: 0 });
type V2ActorSceneView = { lookId: string; label: string; scene: string; image: V2Image; isDefault: boolean; order: number };
function actorSceneViews(actor: V2ActorCard): V2ActorSceneView[] {
  const raw = Array.isArray(actor.scenes) ? actor.scenes.filter((item): item is V2ActorScene => Boolean(item?.image?.src)) : [];
  if (!raw.length) return [{ lookId: actor.id, label: actor.scene || "Default", scene: actor.scene || "Default", image: actor.image, isDefault: true, order: 0 }];
  const sorted = raw.map((item, index) => ({
    lookId: item.lookId ?? item.id ?? `${actor.id}-${index}`,
    label: item.label || item.scene || `Scene ${index + 1}`,
    scene: item.scene || item.label || "Default",
    image: item.image as V2Image,
    isDefault: Boolean(item.isDefault),
    order: Number.isFinite(item.order) ? Number(item.order) : index
  })).sort((left, right) => left.order - right.order);
  const firstDefault = Math.max(0, sorted.findIndex((item) => item.isDefault));
  return sorted.map((item, index) => ({ ...item, isDefault: index === firstDefault }));
}
function actorDefaultScene(actor: V2ActorCard): V2ActorSceneView {
  const scenes = actorSceneViews(actor);
  return scenes.find((scene) => scene.isDefault) ?? scenes[0];
}
function actorSceneNames(actor: V2ActorCard): string[] {
  return Array.from(new Set(actorSceneViews(actor).map((scene) => scene.scene).filter(Boolean)));
}
// Cards open the actor's own page at its flat address (/ai-actors/<name>); the
// stored rows keep their gendered folder, so the link is a rendering projection.
function actorCardHref(actor: Pick<V2ActorCard, "name">): string {
  return actorDetailPath(actor.name) ?? `/${ACTOR_DETAIL_ROOT}`;
}
/** Descriptive fallback for actor cards whose stored image alt is empty. */
function actorImageAlt(actor: Pick<V2ActorCard, "name" | "style" | "scene" | "gender" | "age">): string {
  return [actor.name, actor.style, `${actor.gender} presenter in ${actor.scene}, ${actor.age}`]
    .filter(Boolean)
    .join(", ");
}
// Stored related links still name the gendered actor folder; show them flat.
function actorFlatLinkHref(href: string): string {
  const path = href.replace(/^https?:\/\/[^/]+/i, "").split(/[?#]/)[0] ?? "";
  const segments = path.split("/").filter(Boolean).map((segment) => segment.toLowerCase());
  const rootIndex = segments.indexOf(ACTOR_DETAIL_ROOT);
  const flat = rootIndex >= 0 ? actorFlatRedirectTarget(segments.slice(rootIndex)) : undefined;
  return flat ?? href;
}
function actorFlatLinks(links: { label: string; href: string }[]): { label: string; href: string }[] {
  return links.map((link) => ({ ...link, href: actorFlatLinkHref(link.href) }));
}
const actorDirectoryCss = `
.adc2 .actor-directory-shell{position:relative}
.adc2 .actor-layout{display:grid;grid-template-columns:minmax(0,1fr) 270px;gap:36px;align-items:start}
.adc2 .actor-main{min-width:0;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:28px;align-items:start}
.adc2 .actor-scene-group{padding:0 0 40px;scroll-margin-top:28px}
.adc2 .actor-scene-group[hidden]{display:none}
.adc2 .actor-scene-group h2{font-size:clamp(22px,2.5vw,30px);margin:0 0 16px}
.adc2 .actor-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}
.adc2 .actor-card{min-width:0;overflow:hidden;border:1px solid var(--line);border-radius:18px;background:var(--card);display:flex;flex-direction:column}
.adc2 .actor-card[hidden]{display:none}
.adc2 .actor-card-image{display:block;width:100%;height:auto;aspect-ratio:9/16;object-fit:cover;background:#15151a}
.adc2 .actor-card-copy{display:flex;flex:1;flex-direction:column;align-items:flex-start;padding:14px;gap:8px}
.adc2 .actor-card h3{margin:0;font-size:19px;line-height:1.2}
.adc2 .actor-style{color:var(--ink-2);font-size:14px;line-height:1.45}
.adc2 .actor-tags{color:var(--ink-3);font-size:12px;line-height:1.5;margin:0}
.adc2 .actor-card .btn{margin-top:auto;max-width:100%;padding:9px 12px;font-size:13px;line-height:1.25;text-align:left;white-space:normal}
.adc2 .actor-filters{position:sticky;top:100px;display:flex;flex-direction:column;gap:12px;padding:18px;border:1px solid var(--line);border-radius:18px;background:var(--card)}
.adc2 .actor-filters h2{font-size:17px;margin:0}
.adc2 .actor-filter-row{display:flex;flex-direction:column;gap:5px}
.adc2 .actor-filter-row label{font-size:12px;font-weight:600;color:var(--ink-3);letter-spacing:.04em}
.adc2 .actor-filter-control{width:100%;padding:9px 10px;border:1px solid var(--line-2);border-radius:10px;background:var(--bg-2);color:var(--ink);font:inherit;font-size:13px}
.adc2 .actor-filter-control:focus-visible{outline:2px solid var(--pink);outline-offset:2px}
.adc2 .actor-filter-count{font-size:12px;color:var(--ink-3);min-height:18px}
.adc2 .actor-grid.actorgroup-list{grid-template-columns:repeat(4,minmax(0,1fr));list-style:none;margin:0;padding:0}
.adc2 .cardlist .actor-hub-image{object-position:center top}
@media(max-width:1100px){.adc2 .actor-grid.actorgroup-list{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media(max-width:900px){.adc2 .actor-layout{grid-template-columns:minmax(0,1fr);gap:20px}.adc2 .actor-filters{position:static;grid-row:1;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));align-items:end}.adc2 .actor-filters h2,.adc2 .actor-filter-count{grid-column:1/-1}}
@media(max-width:760px){.adc2 .actor-grid.actorgroup-list{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:640px){.adc2 .actor-main{grid-template-columns:minmax(0,1fr)}.adc2 .actor-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.adc2 .actor-card-copy{padding:11px}.adc2 .actor-card h3{font-size:17px}.adc2 .actor-card .btn{font-size:12px}.adc2 .actor-filters{grid-template-columns:repeat(2,minmax(0,1fr));padding:13px}.adc2 .actor-filter-row label{font-size:11px}.adc2 .actor-filter-control{font-size:12px;padding:8px 7px}}
`;

function ActorDirectoryPage({ data, r }: Props) {
  const actors = list<V2ActorCard>(data.actors);
  const genders = Array.from(new Set(actors.map((actor) => actor.gender))).sort();
  const ages = Array.from(new Set(actors.map((actor) => actor.age))).sort();
  const howTo = list<V2Item>(data.howTo);
  const honesty = data.honesty as { h2: string; items: V2Item[] } | undefined;
  const cta = data.cta as { title: string; lead: string; href: string } | undefined;
  const relatedGroups = list<{ title: string; links: { label: string; href: string }[] }>(data.relatedGroups);
  const actorRelatedLinks = list<{ label: string; href: string }>(data.relatedLinks);
  const actorVisual = data.visual as V2Visual | undefined;
  const hubs = [
    { id: "all", label: "All Scenes" },
    { id: "indoor", label: "Indoor (All)" },
    { id: "outdoor", label: "Outdoor & Park" },
    { id: "living", label: "Living Room & Home" },
    { id: "kitchen", label: "Kitchen" },
    { id: "office", label: "Office & Podcast" },
    { id: "cafe", label: "Cafe" },
    { id: "gym", label: "Gym & Fitness" },
    { id: "car", label: "Car & Travel" }
  ];
  const hubForScene = (scene: string) => {
    const value = scene.toLowerCase();
    if (/kitchen/.test(value)) return "kitchen";
    if (/office|podcast|interview|reporting|classroom|studio/.test(value)) return "office";
    if (/cafe/.test(value)) return "cafe";
    if (/gym|fitness|exercise|yoga/.test(value)) return "gym";
    if (/car/.test(value)) return "car";
    if (/outdoor|garden|beach|pool|shopping|sports|travel/.test(value)) return "outdoor";
    return "living";
  };
  const actorHubIds = (actor: V2ActorCard) => {
    const names = actorSceneNames(actor);
    if (!names.length) names.push(actorDefaultScene(actor).scene);
    const specific = new Set<string>(names.map(hubForScene));
    if (["living", "kitchen", "office", "cafe", "gym"].some((hub) => specific.has(hub))) specific.add("indoor");
    if (specific.has("outdoor")) specific.add("outdoor");
    return Array.from(specific).join("|");
  };
  const legacyScenes = list<{ label: string; href: string }>(data.legacySceneLinks);
  const legacyAges = list<{ label: string; href: string }>(data.legacyAgeLinks);
  const generatedSceneLinks = (legacyScenes.length ? legacyScenes : list<string>(data.actorScenes).map((scene) => ({ label: scene, href: `/ai-actors/scene/${scene.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}` })));
  const generatedAgeLinks = legacyAges.length ? legacyAges : ["20s", "30s", "40s", "50s", "60s+"].map((label) => ({ label, href: `/ai-actors/age-range/${label === "60s+" ? "60s-plus" : label}` }));
  const directoryHeading = text(data.directoryH2) || "Cast by Scene, Gender, and Age";
  const multiSceneActors = actors.filter((actor) => actorSceneViews(actor).length > 1);
  const collageActors = multiSceneActors.slice(0, 4);
  const modalActors: PublicActorScene[] = actors.map((actor) => ({
    id: actor.id,
    name: actor.name,
    gender: actor.gender,
    age: actor.age,
    style: actor.style || "",
    use: actor.use || "",
    detailHref: actorCardHref(actor),
    createHref: actor.href || "/app/create",
    scenes: actorSceneViews(actor).map((scene, index) => ({ id: scene.lookId || `${actor.id}-${index}`, label: scene.label || scene.scene || `Scene ${index + 1}`, scene: scene.scene || scene.label || "Scene", image: scene.image }))
  }));
  const whyBlock = {
    eyebrow: "Why use it",
    title: text(data.benefitsH2) || "Why Shops Cast an AI Actor",
    lead: text(data.benefitsLead) || "Move faster, test more than one face, and keep the line you already approved.",
    columns: 3 as const,
    variant: "why" as const,
    items: list<V2Item>(data.benefits).map((item, index) => ({
      title: item.t,
      body: item.d,
      badge: ["Fast Launch", "A/B Hooks", "Script Lock"][index] ?? "",
      image: item.img
    }))
  };
  const whereSection = list<V2MoreSection>(data.more_sections)[0];
  const whereBlock = whereSection ? {
    eyebrow: "Where it runs",
    title: whereSection.h2 || "Where an AI Actor Can Carry the Ad",
    lead: whereSection.lead || "The same face can sell in the places you already publish.",
    columns: 4 as const,
    variant: "where" as const,
    items: list<V2Item>(whereSection.items).map((item, index) => ({
      title: item.t,
      body: item.d,
      badge: ["Paid Social", "Product Page", "TikTok & Reels", "Feature Demo"][index] ?? "",
      image: item.img
    }))
  } : undefined;
  return <>
    <Crumbs items={data.breadcrumbs} r={r} />
    <PageHero eyebrow={data.eyebrow} lead={data.lead} right={collageActors.length ? <div className="actor-hero-collage" aria-label="Verified live multi-scene AI actors">{collageActors.map((actor) => {
      const scenes = actorSceneViews(actor);
      const primary = scenes[0];
      const secondary = scenes[1];
      return <figure key={actor.id}>
        <Img fallbackAlt={`${actor.name} in ${primary.scene}`} eager image={primary.image} r={r} />
        {secondary ? <span className="actor-hero-collage-inset"><Img fallbackAlt={`${actor.name} in ${secondary.scene}`} image={secondary.image} r={r} /></span> : null}
        <figcaption>{actor.name} · {secondary?.label || primary.label}</figcaption>
      </figure>;
    })}</div> : undefined} title={data.h1}>
      <div className="actor-hero-pills" aria-label="Jump to an actor scene">
        {hubs.filter((hub) => hub.id !== "all").map((hub) => <a data-actor-hub-jump={hub.id} href="#actor-directory" key={hub.id}>{hub.label}</a>)}
      </div>
      {multiSceneActors.length ? <p className="v-dir-notice" style={{ marginTop: 14 }}>Preview real multi-scene presenters in the library. {multiSceneActors.length} of {actors.length} actors include multiple verified live scenes.</p> : null}
    </PageHero>
    <section className="actor-directory-section" id="actor-directory" aria-label="AI actor directory">
      <div className="wrap">
        <div className="sec-head actor-directory-head">
          <div className="eyebrow">AI Actors Library</div>
          <h2>{directoryHeading}</h2>
          <p>Browse {actors.length} built-in AI actors by real-life scene, gender, and age. Preview each face before choosing a presenter.</p>
        </div>
        <style>{actorDirectoryCss}</style>
        <style dangerouslySetInnerHTML={{ __html: `
          .adc2 .actor-hero-pills{display:flex;flex-wrap:wrap;gap:8px;margin-top:18px}
          .adc2 .actor-hero-pills a{display:inline-flex;padding:7px 12px;border:1px solid var(--line-2);border-radius:999px;background:rgba(255,255,255,.04);color:var(--ink-2);font-size:12.5px;font-weight:600;text-decoration:none}
          .adc2 .actor-hero-pills a:hover{border-color:rgba(139,92,246,.6);background:rgba(139,92,246,.16);color:#fff}
          .adc2 .actor-directory-head{margin-bottom:22px}
          .adc2 .actor-directory-bar{display:flex;flex-direction:column;gap:14px;margin-bottom:22px}
          .adc2 .actor-hub-tabs{display:flex;flex-wrap:wrap;gap:7px}
          .adc2 .actor-hub-tabs button{padding:7px 12px;border:1px solid var(--line);border-radius:999px;background:var(--card);color:var(--ink-2);font:inherit;font-size:12.5px;font-weight:600;cursor:pointer}
          .adc2 .actor-hub-tabs button[aria-pressed="true"]{border-color:rgba(139,92,246,.65);background:rgba(139,92,246,.2);color:#fff}
          .adc2 .actor-toolbar{display:flex;flex-wrap:wrap;align-items:end;gap:12px;padding:14px;border:1px solid var(--line);border-radius:14px;background:rgba(12,12,14,.65)}
          .adc2 .actor-toolbar label{display:flex;flex-direction:column;gap:5px;font-size:12px;font-weight:600;color:var(--ink-3)}
          .adc2 .actor-toolbar input,.adc2 .actor-toolbar select{padding:8px 10px;border:1px solid var(--line-2);border-radius:8px;background:#0c0c0f;color:var(--ink);font:inherit;font-size:13px}
          .adc2 .actor-toolbar input{min-width:190px}
          .adc2 .actor-directory-count{margin-left:auto;color:var(--ink-3);font-size:12.5px;font-weight:600}
          .adc2 .actor-directory-section .actor-grid{grid-template-columns:repeat(4,minmax(0,1fr))}
          .adc2 .actor-card[hidden]{display:none!important}
          .adc2 .actor-card-image{width:100%;height:auto;aspect-ratio:4/4.7;object-fit:cover;object-position:center top}
          .adc2 .actor-scene-count{position:absolute;left:10px;top:10px;z-index:2;padding:3px 8px;border:1px solid rgba(255,255,255,.24);border-radius:999px;background:rgba(6,6,10,.78);color:#fff;font-size:10.5px;font-weight:700}
          .adc2 .actor-grid .actor-card{position:relative}
          .adc2 .actor-card-actions{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px;width:100%;margin-top:auto;padding-top:8px}
          .adc2 .actor-card-actions .actor-card-scene-btn,.adc2 .actor-card-actions .btn{display:inline-flex;align-items:center;justify-content:center;width:100%;min-height:38px;margin:0;padding:8px 7px;border-radius:10px;font-size:11.5px;font-weight:700;line-height:1.15;text-align:center;white-space:nowrap}
          .adc2 .actor-card-actions .actor-card-scene-btn{border:1px solid var(--line-2);background:rgba(255,255,255,.04);color:#c4b5fd}
          .adc2 .actor-card-actions .actor-card-scene-btn:hover{border-color:rgba(139,92,246,.6);background:rgba(139,92,246,.16);color:#fff}
          .adc2 .actor-card-actions .btn{border:1px solid transparent;background:var(--grad);color:#fff;box-shadow:0 6px 18px rgba(139,92,246,.2)}
          .adc2 .actor-card-actions .btn:hover{filter:brightness(1.07)}
          .adc2 .actor-legacy-links{margin:20px 0 56px;padding:16px 18px;border:1px solid var(--line);border-radius:14px;background:var(--card)}
          .adc2 .actor-legacy-links>summary{cursor:pointer;color:#c4b5fd;font-weight:600}
          .adc2 .actor-legacy-links h3{margin:18px 0 10px;font-size:14px}
          .adc2 .actor-legacy-links ul{display:flex;flex-wrap:wrap;gap:8px;margin:0;padding:0;list-style:none}
          .adc2 .actor-legacy-links a{display:inline-flex;padding:5px 9px;border:1px solid var(--line);border-radius:999px;color:var(--ink-2);font-size:12px;text-decoration:none}
          .adc2 .actor-legacy-links a:hover{color:#fff;border-color:var(--line-2)}
          @media(max-width:1040px){.adc2 .actor-directory-section .actor-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}
          @media(max-width:760px){.adc2 .actor-directory-section .actor-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.adc2 .actor-toolbar{align-items:stretch}.adc2 .actor-toolbar label{flex:1 1 140px}.adc2 .actor-directory-count{margin-left:0;width:100%}}
          @media(max-width:480px){.adc2 .actor-directory-section .actor-grid{grid-template-columns:minmax(0,1fr)}}
        ` }} />
        <div className="actor-directory-shell">
          <div className="actor-directory-bar">
            <div className="actor-hub-tabs" role="group" aria-label="Filter actors by scene">
              {hubs.map((hub, index) => <button aria-pressed={index === 0 ? "true" : "false"} data-actor-hub={hub.id} key={hub.id} type="button">{hub.label}</button>)}
            </div>
            <div className="actor-toolbar">
              <label htmlFor="actor-search">Search actor<input data-actor-search id="actor-search" placeholder="Name, scene, or style" type="search" /></label>
              <label htmlFor="actor-filter-gender">Gender<select className="actor-filter-control" data-actor-filter="gender" defaultValue="" id="actor-filter-gender"><option value="">All genders</option>{genders.map((gender) => <option key={gender} value={gender}>{gender}</option>)}</select></label>
              <label htmlFor="actor-filter-age">Age<select className="actor-filter-control" data-actor-filter="age" defaultValue="" id="actor-filter-age"><option value="">All ages</option>{ages.map((age) => <option key={age} value={age}>{age}</option>)}</select></label>
              <span aria-live="polite" className="actor-directory-count actor-filter-count">{actors.length} actors</span>
            </div>
          </div>
          <div className="actor-grid actor-directory-grid">
            {actors.map((actor, index) => {
              const defaultScene = actorDefaultScene(actor);
              const sceneCount = actorSceneViews(actor).length;
              return <article className="actor-card" data-age={actor.age} data-gender={actor.gender} data-hubs={actorHubIds(actor)} data-name={`${actor.name} ${actor.style || ""} ${actor.use || ""}`} data-scene={defaultScene.scene} data-scenes={actorSceneNames(actor).join("|")} data-use={actor.use} data-categories={(actor.goodAt ?? []).join("|")} key={actor.id}>
                <Img className="actor-card-image" eager={index < 2} fallbackAlt={actorImageAlt(actor)} image={{ ...defaultScene.image, src: aidreamcapesV2ResponsivePosterSrc(defaultScene.image.src) }} r={r} {...aidreamcapesV2ResponsiveImageProps(defaultScene.image.src, AIDREAMCAPES_V2_ACTOR_CARD_SIZES)} />
                {sceneCount > 1 ? <span className="actor-scene-count">{sceneCount} live scenes</span> : null}
                <div className="actor-card-copy">
                  <h3>{actor.name}</h3>
                  <p className="actor-style">{actor.style}</p>
                  <p className="actor-tags">{actor.gender} · {actor.age} · {actor.use}</p>
                  <div className="actor-card-actions">
                    <button className="actor-card-scene-btn" data-actor-scene-open={actor.id} type="button">Preview Scenes{sceneCount > 1 ? ` (${sceneCount})` : ""}</button>
                    <a className="btn btn-grad" href={r.href(actorCardHref(actor))}>Meet {actor.name} →</a>
                  </div>
                </div>
              </article>;
            })}
          </div>
        </div>
      </div>
    </section>
    <AidreamcapesV2ActorFilters />
    <PublicActorSceneModal actors={modalActors} />
    <section className="actor-support-copy"><div className="wrap"><Intro paras={list<string>(data.intro)} /></div></section>
    {whyBlock.items.length ? <CatalogCardsSection block={whyBlock} r={r} /> : null}
    {actorVisual ? <VisualSteps buttonLabel="Make my video" stepsH2={text(data.stepsH2)} stepsLead={text(data.stepsLead)} visual={actorVisual} r={r} /> : null}
    {howTo.length ? <Section eyebrow="How it works" lead={text(data.stepsLead)} title={text(data.stepsH2) || "Make a spoken product ad"}><Steps items={howTo} /></Section> : null}
    {whereBlock && whereBlock.items.length ? <CatalogCardsSection block={whereBlock} r={r} /> : null}
    {honesty ? <Section eyebrow="Responsible use" title={honesty.h2}><Boxes className="ben" items={honesty.items} /></Section> : null}
    <ReviewWall block={data.reviews as V2ReviewBlock | undefined} r={r} variant="actors" />
    <Faq items={data.faq} openFirst={false} title={text(data.faqH2) || "Questions About AI Actors for Video Ads"} r={r} />
    {cta?.href ? <CtaBand href={r.href(cta.href)} lead={cta.lead} r={r} title={cta.title} /> : null}
    {(relatedGroups.length || actorRelatedLinks.length) ? <Section eyebrow="Explore more" lead={text(data.relatedLead) || undefined} title={text(data.relatedH2) || "Related Tools"}>
      {actorRelatedLinks.length ? <ThematicLinkChips links={actorRelatedLinks} r={r} /> : null}
      {relatedGroups.length ? <div style={{ marginTop: 22 }}><RelatedLinkGroups groups={relatedGroups.map((group) => ({ ...group, links: actorFlatLinks(group.links) }))} r={r} /></div> : null}
    </Section> : null}
    <div className="wrap">
      <details className="actor-legacy-links">
        <summary>Browse all 31 scene tags &amp; 5 age ranges</summary>
        <h3>Scene tags</h3>
        <ul>{generatedSceneLinks.map((link) => <li key={link.href}><WorkspaceEntryLink href={link.href}>{link.label}</WorkspaceEntryLink></li>)}</ul>
        <h3>Age ranges</h3>
        <ul>{generatedAgeLinks.map((link) => <li key={link.href}><WorkspaceEntryLink href={link.href}>{link.label}</WorkspaceEntryLink></li>)}</ul>
      </details>
    </div>
  </>;
}

function ActorPageFooter({ data, r, cta }: { data: V2Data; r: V2Resolvers; cta?: { title: string; lead: string; href: string } | undefined }) {
  const links = actorFlatLinks(list<{ label: string; href: string }>(data.relatedLinks));
  return <>
    {links.length ? <RelatedLinksSection lead={text(data.relatedLead) || undefined} links={links} r={r} title={text(data.relatedH2) || "Related Pages"} /> : null}
    <Faq items={data.faq} title="Questions" r={r} />
    {cta?.href ? <CtaBand note={text(data.startNote)} href={r.href(cta.href)} lead={cta.lead} r={r} title={cta.title} /> : null}
  </>;
}

// A hub page (/ai-actors/scene, /ai-actors/age-range): one linked card per directory page.
function ActorHubPage({ data, r }: Props) {
  const items = list<{ label: string; href: string; text: string; image: V2Image }>(data.items);
  return <>
    <Crumbs items={data.breadcrumbs} r={r} />
    <PageHero eyebrow={data.eyebrow} lead={data.lead} title={data.h1} />
    <section style={{ paddingBottom: 40 }}><div className="wrap"><Intro paras={list<string>(data.intro)} r={r} /></div></section>
    <section style={{ paddingBottom: 60 }}>
      <div className="wrap cardlist">
        {items.map((item) => (
          <article className="cardlist-card" key={item.href}>
            <Img className="actor-hub-image" fallbackAlt={item.label} image={item.image} r={r} />
            <div><b><WorkspaceEntryLink className="card-title" href={r.href(item.href)}>{item.label}</WorkspaceEntryLink></b><span>{item.text}</span></div>
          </article>
        ))}
      </div>
    </section>
    <ActorPageFooter cta={data.cta as { title: string; lead: string; href: string } | undefined} data={data} r={r} />
  </>;
}

// A category page (/ai-actors/scene/<scene>, /ai-actors/men, /ai-actors/women,
// /ai-actors/age-range/<range>): the same actor cards as the home directory, but only
// the actors of this category, each card opening the actor's own page.
function ActorCategoryPage({ data, r }: Props) {
  const actors = list<V2ActorCard>(data.actors);
  return <>
    <Crumbs items={data.breadcrumbs} r={r} />
    <PageHero eyebrow={data.eyebrow} lead={data.lead} title={data.h1} />
    <section style={{ paddingBottom: 34 }}><div className="wrap"><Intro paras={list<string>(data.intro)} r={r} /></div></section>
    <section className="actor-directory-section" aria-label="AI actors in this category">
      <div className="wrap">
        <style>{actorDirectoryCss}</style>
        <ul className="actor-grid actorgroup-list">
          {actors.map((actor, index) => {
            const defaultScene = actorDefaultScene(actor);
            const sceneCount = actorSceneViews(actor).length;
            return <li className="actor-card" data-age={actor.age} data-gender={actor.gender} data-scene={defaultScene.scene} data-scenes={actorSceneNames(actor).join("|")} data-use={actor.use} data-categories={(actor.goodAt ?? []).join("|")} key={actor.id}>
              <Img className="actor-card-image" eager={index < 2} fallbackAlt={actorImageAlt(actor)} image={{ ...defaultScene.image, src: aidreamcapesV2ResponsivePosterSrc(defaultScene.image.src) }} r={r} />
              <div className="actor-card-copy">
                <h3>{actor.name}</h3>
                <p className="actor-style">{actor.style}</p>
                <p className="actor-tags">{actor.gender} · {actor.age} · {actor.use}{sceneCount > 1 ? ` · ${sceneCount} scenes` : ""}</p>
                <a className="btn btn-grad" href={r.href(actorCardHref(actor))}>Meet {actor.name} →</a>
              </div>
            </li>;
          })}
        </ul>
      </div>
    </section>
    <ActorPageFooter cta={data.cta as { title: string; lead: string; href: string } | undefined} data={data} r={r} />
  </>;
}

// One presenter's own page (/ai-actors/men|women/<name>): portrait, facts, a sample
// line and the workspace button preloaded with the ad format.
const actorDetailCss = `
.adc2 .actor-detail{display:grid;grid-template-columns:minmax(0,340px) minmax(0,1fr);gap:40px;align-items:start;padding-bottom:40px}
.adc2 .actor-detail-media{position:relative;min-width:0}
.adc2 .actor-detail-stage{position:relative;overflow:hidden;border-radius:18px;border:1px solid var(--line);background:#15151a}
.adc2 .actor-detail-look[hidden]{display:none}
.adc2 .actor-detail-media img{width:100%;aspect-ratio:9/16;object-fit:contain;border-radius:18px;border:1px solid var(--line);background:#0b0b0f}
.adc2 .actor-detail-stage img{border:0;border-radius:0;display:block}
.adc2 .actor-detail-default{position:absolute;top:12px;left:12px;display:inline-flex;align-items:center;gap:4px;padding:5px 9px;border-radius:999px;background:rgba(12,14,20,.78);color:#fff;font-size:11px;font-weight:700}
.adc2 .actor-detail-default[hidden]{display:none}
.adc2 .actor-detail-counter{position:absolute;left:50%;bottom:12px;transform:translateX(-50%);padding:6px 12px;border-radius:999px;background:rgba(12,14,20,.82);color:#fff;font-size:12px;font-weight:600;white-space:nowrap}
.adc2 .actor-detail-scenes{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px;margin-top:12px}
.adc2 .actor-detail-scene{display:flex;flex-direction:column;gap:5px;min-width:0;padding:0;border:0;background:transparent;color:inherit;text-align:left;cursor:pointer}
.adc2 .actor-detail-scene img{aspect-ratio:9/16;border-radius:10px;border:2px solid transparent;object-fit:contain;background:#0b0b0f}
.adc2 .actor-detail-scene[aria-pressed="true"] img{border-color:var(--purple)}
.adc2 .actor-detail-scene span{overflow:hidden;font-size:11.5px;font-weight:600;text-overflow:ellipsis;white-space:nowrap}
@media(max-width:480px){.adc2 .actor-detail-scenes{grid-template-columns:repeat(4,minmax(0,1fr))}}
.adc2 .actor-detail-info{display:flex;flex-direction:column;gap:22px;min-width:0}
.adc2 .actor-detail-facts{display:grid;grid-template-columns:max-content minmax(0,1fr);gap:10px 24px;font-size:15px;margin:0}
.adc2 .actor-detail-facts dt{color:var(--ink-3);font-weight:600;font-size:12px;letter-spacing:.06em;text-transform:uppercase;align-self:center}
.adc2 .actor-detail-facts dd{margin:0;color:var(--ink);word-break:break-word}
.adc2 .actor-detail-line{border-left:3px solid var(--purple);background:rgba(139,92,246,.08);border-radius:0 12px 12px 0;padding:14px 18px;color:var(--ink-2);font-size:15.5px;line-height:1.6;margin:0}
.adc2 .actor-detail-line b{display:block;font-size:12px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:var(--ink-3);margin-bottom:6px}
.adc2 .actor-detail-actions{display:flex;flex-wrap:wrap;gap:12px;align-items:center}
.adc2 .actor-detail-actions p.start-note{width:100%}
@media(max-width:860px){.adc2 .actor-detail{grid-template-columns:minmax(0,1fr);gap:24px}.adc2 .actor-detail-media{max-width:340px}}
.adc2 .actor-pilot{margin-top:28px;padding:22px 24px;border:1px solid var(--line);border-radius:16px;background:var(--card)}
.adc2 .actor-pilot h2{margin:18px 0 8px;font-size:1.05rem}
.adc2 .actor-pilot h2:first-child{margin-top:0}
.adc2 .actor-pilot p,.adc2 .actor-pilot li,.adc2 .actor-pilot dd{color:var(--ink-2);font-size:.95rem;line-height:1.65}
.adc2 .actor-pilot ul{margin:0;padding-left:20px}
.adc2 .actor-pilot dl{margin:0;display:grid;gap:12px}
.adc2 .actor-pilot dt{font-weight:700;font-size:.95rem}
.adc2 .actor-pilot dd{margin:3px 0 0}
`;

function ActorDetailPage({ data, r }: Props) {
  const actor = data.actor as V2ActorDetail | undefined;
  if (!actor) return null;
  const facts = list<[string, string]>(data.facts);
  const pilot = buildActorPilotContentByName(actor.name);
  const scenes = actorSceneViews(actor);
  const defaultScene = actorDefaultScene(actor);
  const multiScene = scenes.length > 1;
  const displayFacts = multiScene
    ? facts.map(([label, value]) => label === "Scene" ? ["Scenes", scenes.map((scene) => scene.label).join(" · ")] as [string, string] : [label, value] as [string, string])
    : facts;
  return <>
    <Crumbs items={actorFlatLinks(data.breadcrumbs)} r={r} />
    <PageHero eyebrow={data.eyebrow} lead={data.lead} title={data.h1} />
    <section className="actor-detail-section" aria-label="AI actor profile">
      <div className="wrap">
        <style>{actorDetailCss}</style>
        <AidreamcapesV2ActorScenes />
        <div className="actor-detail">
          <div className="actor-detail-media" data-actor-scene-detail data-selected-look={defaultScene.lookId}>
            <div className="actor-detail-stage">
              {scenes.map((scene) => <div className="actor-detail-look" data-actor-scene-image data-look-id={scene.lookId} hidden={!scene.isDefault} key={scene.lookId}>
                <Img eager={scene.isDefault} fallbackAlt={`${actor.name} — ${scene.label}`} image={{ ...scene.image, src: aidreamcapesV2ResponsivePosterSrc(scene.image.src) }} r={r} />
              </div>)}
              {multiScene ? <>
                <span className="actor-detail-default" data-actor-scene-badge>Default</span>
                <span className="actor-detail-counter" data-actor-scene-counter>{defaultScene.label} · 1 / {scenes.length}</span>
              </> : null}
            </div>
            {multiScene ? <div className="actor-detail-scenes" role="group" aria-label={`Choose a scene for ${actor.name}`}>
              {scenes.map((scene) => <button type="button" className={`actor-detail-scene${scene.isDefault ? " is-selected" : ""}`} data-actor-scene-option data-look-id={scene.lookId} data-label={scene.label} data-default={scene.isDefault ? "true" : "false"} aria-pressed={scene.isDefault} key={scene.lookId}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={aidreamcapesV2ResponsivePosterSrc(scene.image.src)} alt="" width={160} height={200} loading="lazy" decoding="async" />
                <span>{scene.label}</span>
              </button>)}
            </div> : null}
          </div>
          <div className="actor-detail-info">
            <Intro paras={list<string>(data.intro)} r={r} />
            <dl className="actor-detail-facts">
              {displayFacts.map(([label, value]) => <Fragment key={label}><dt>{label}</dt><dd>{value}</dd></Fragment>)}
            </dl>
            <blockquote className="actor-detail-line"><b>Sample line</b>“{actor.line}”</blockquote>
            <div className="actor-detail-actions">
              <WorkspaceEntryLink className="btn btn-grad" href={r.href("/app/create/ai-actors")} entry={actorWorkspaceEntry(actor)} data-actor-workspace-entry="true">Put {actor.name} in your next ad →</WorkspaceEntryLink>
              <StartNote note={text(data.startNote)} r={r} />
            </div>
          </div>
        </div>
        {pilot ? (
          <div className="actor-pilot">
            <h2>About {actor.name}</h2>
            <p>{pilot.profile}</p>
            <h2>Voice & delivery</h2>
            <p>{pilot.voice}</p>
            <h2>Sample scripts</h2>
            <ul>{pilot.scripts.map((item) => <li key={item}>“{item}”</li>)}</ul>
            <h2>Questions</h2>
            <dl>{pilot.faq.map((item) => <div key={item.q}><dt>{item.q}</dt><dd>{item.a}</dd></div>)}</dl>
          </div>
        ) : null}
      </div>
    </section>
    <ActorPageFooter cta={data.cta as { title: string; lead: string; href: string } | undefined} data={data} r={r} />
  </>;
}

/** Anatomy terms the tutorial prompts use; line-leading occurrences render
 * bold so readers can scan the prompt's parts. React escapes the text. */
const PROMPT_TERM_RE = /(Shot \d+ \[[^\]]+\]|Image \d+|Character:|Audio:|Negative prompt:)/g;

function formatPromptBody(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(PROMPT_TERM_RE)) {
    const start = match.index ?? 0;
    if (start > last) nodes.push(text.slice(last, start));
    nodes.push(<b key={`t${start}`}>{match[0]}</b>);
    last = start + match[0].length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

/** A real template-wall prompt inside an article body: card head, the prompt
 * itself with anatomy terms bolded, the part-by-part walkthrough, and notes. */
function ArticlePromptFigure({ prompt }: { prompt: V2SectionPrompt }) {
  return (
    <figure className="article-prompt">
      <div className="article-prompt-head">
        <span className="article-prompt-tag">{prompt.label}</span>
        <b>{prompt.title}</b>
      </div>
      <pre>{formatPromptBody(prompt.body)}</pre>
      {prompt.parts?.length ? (
        <ul className="article-prompt-parts">
          {prompt.parts.map((part) => (
            <li key={part.term}>
              <span>{part.term}</span>
              <p>{part.text}</p>
            </li>
          ))}
        </ul>
      ) : null}
      {prompt.notes?.length ? (
        <div className="article-prompt-notes">
          {prompt.notes.map((note) => <span key={note}>{note}</span>)}
        </div>
      ) : null}
    </figure>
  );
}

/** A real example clip inside an article body. The budgeted preview component
 * keeps playback silent, viewport-gated and capped like every gallery card;
 * the figure just frames it for prose width and points at the detail page. */
function ArticleVideoFigure({ video, r }: { video: V2SectionVideo; r: V2Resolvers }) {
  const portrait = !video.width || !video.height ? true : video.height > video.width;
  return (
    <figure className="article-video" data-orient={portrait ? "portrait" : "landscape"}>
      <Adc2VideoPreview
        ariaLabel={video.alt}
        media={{
          src: r.asset(video.src),
          previewSrc: video.previewSrc ? r.asset(video.previewSrc) : undefined,
          poster: r.asset(aidreamcapesV2ResponsivePosterSrc(video.poster)),
          width: video.width,
          height: video.height,
          duration: video.duration,
          name: video.alt
        }}
        posterEager
      />
      {video.caption ? <figcaption>{video.caption}</figcaption> : null}
      {video.href ? <WorkspaceEntryLink className="article-video-link" href={r.href(video.href)}>Open this example →</WorkspaceEntryLink> : null}
    </figure>
  );
}

function ArticlePage({ data, r }: Props) {
  const sections = list<V2Section>(data.sections);
  const checklist = list<string>(data.checklist);
  const related = list<{ label: string; href: string; text: string }>(data.related);
  const tryBox = data.tryBox as { title: string; text: string; href: string; label: string; more?: { label: string; href: string } } | undefined;
  const tryAfter = Math.max(0, Math.ceil(sections.length / 2) - 1);
  return (
    <>
      <article>
        <Crumbs items={data.breadcrumbs} r={r} />
        <section className="ahero">
          <div className="wrap">
            <div className="eyebrow">{data.eyebrow}</div>
            <h1>{data.h1}</h1>
            {text(data.subtitle) ? <h2 style={{ margin: "14px auto 0", maxWidth: 760, color: "#d7d0e2", fontSize: "clamp(1.05rem, 2.2vw, 1.42rem)", fontWeight: 600, lineHeight: 1.4, letterSpacing: "-0.012em" }}>{text(data.subtitle)}</h2> : null}
            <p className="lead">{data.lead}</p>
            <p className="meta-line">{String(data.minutes)} min read · {BRAND_NAME}</p>
            <Img eager fallbackAlt={String(data.h1 ?? "")} image={data.image as V2Image} r={r} />
          </div>
        </section>
        <div className="wrap prose" style={{ paddingBottom: 40 }}>
          {sections.map((section, sectionIndex) => (
            <div key={section.h2}>
              <h2>{section.h2}</h2>
              {section.paras.map((para, index) => <p key={index}><RichText r={r} text={para} /></p>)}
              {section.prompt ? <ArticlePromptFigure prompt={section.prompt} /> : section.video ? <ArticleVideoFigure video={section.video} r={r} /> : section.img ? <figure className="article-section-media"><Img fallbackAlt={section.h2} image={section.img} r={r} /></figure> : null}
              {tryBox && sectionIndex === tryAfter ? (
                <aside className="trybox">
                  <b>{tryBox.title}</b>
                  <span>{tryBox.text}</span>
                  <div className="row">
                    <WorkspaceEntryLink className="btn btn-grad" href={r.href(tryBox.href)}>{tryBox.label} →</WorkspaceEntryLink>
                    {tryBox.more ? <WorkspaceEntryLink className="trymore" href={r.href(tryBox.more.href)}>{tryBox.more.label}</WorkspaceEntryLink> : null}
                  </div>
                </aside>
              ) : null}
            </div>
          ))}
          {checklist.length ? <><h2>Checklist</h2><ul className="check">{checklist.map((item) => <li key={item}>{item}</li>)}</ul></> : null}
          {related.length ? (
            <>
              <h2>Related</h2>
              <div className="related">
                {related.map((item) => <article className="related-card" key={item.href}><b><WorkspaceEntryLink className="card-title" href={r.href(item.href)}>{item.label}</WorkspaceEntryLink></b><span>{item.text}</span></article>)}
              </div>
            </>
          ) : null}
          <BlogNeighbors next={data.next as BlogNeighborLink | undefined} prev={data.prev as BlogNeighborLink | undefined} r={r} />
        </div>
      </article>
      <Faq items={data.faq} title="Questions" r={r} />
      <CtaBand note={text(data.startNote)} href={tryBox?.href ?? "/app/create"} lead={ctaLead(data, "Upload a product photo and try it.")} r={r} secondary={false} title={ctaTitle(data, "Put it into practice")} />
    </>
  );
}

function ProseSections({ sections, r }: { sections: V2Section[]; r: V2Resolvers }) {
  return (
    <div className="wrap prose" style={{ paddingBottom: 60 }}>
      {sections.map((section) => (
        <div key={section.h2}>
          <h2>{section.h2}</h2>
          {section.paras.map((para, index) => <p key={index}><RichText r={r} text={para} /></p>)}
          {section.img ? <figure className="article-section-media"><Img image={section.img} r={r} fallbackAlt={section.h2} /></figure> : null}
        </div>
      ))}
    </div>
  );
}

function NextLinks({ data, r }: { data: V2Data; r: V2Resolvers }) {
  const links = list<{ label: string; href: string; text: string }>(data.next);
  if (!links.length) return null;
  return (
    <Section eyebrow="Keep going" title="Where to Go Next">
      <div className="related">
        {links.map((item) => <article className="related-card" key={item.href}><b><WorkspaceEntryLink className="card-title" href={r.href(item.href)}>{item.label}</WorkspaceEntryLink></b><span>{item.text}</span></article>)}
      </div>
    </Section>
  );
}

function SimplePage({ data, r, layout, company }: Props & { layout: string; company?: V2Company }) {
  const heroImage = data.image as V2Image | undefined;
  const hero = <><Crumbs items={data.breadcrumbs} r={r} /><PageHero eyebrow={data.eyebrow} lead={data.lead} right={heroImage?.src ? <HeroMedia fallbackAlt={String(data.h1 ?? "")} media={{ kind: "image", image: heroImage }} r={r} /> : undefined} title={data.h1} /></>;
  // Offer banner for the pricing layout; the component renders null without page data.
  const promoBanner = <AidreamcapesV2PromoBanner banner={data.promoBanner} r={r} />;
  if (layout === "pricing") {
    const tiers = list<V2PricingTier>(data.tiers);
    if (tiers.length) {
      const head = record(data.pricingSectionHead);
      return (
        <>
          {hero}
          {promoBanner}
          <AidreamcapesPricingPromoPopup
            siteId={AIVIDEOSUGC_SITE_ID}
            data={record(data.promoPopup) as PricingPromoPopupData}
            starterHref={r.href("/app/create/starter-offer")}
            creatorHref={r.href("/partners#free-credits")}
          />
          <Section
            eyebrow={typeof head.eyebrow === "string" ? head.eyebrow : "Plans & Credits"}
            lead={typeof head.lead === "string" ? head.lead : undefined}
            title={typeof head.title === "string" ? head.title : "Pay Once, Create All Month"}
          >
            <AidreamcapesPricingPage
              promoCards={list<{ key?: string; badge?: string; title?: string; cta?: string; href?: string }>(record(data.promoStrip).cards).filter((card): card is typeof card & { href: string } => typeof card.href === "string").map((card) => ({ ...card, href: r.href(card.href) }))}
              creditSchedule={{
                photoCredits: numberField(record(data.creditSchedule).photoCredits, 24),
                fifteenSecondVideoCredits: numberField(record(data.creditSchedule).fifteenSecondVideoCredits, 60)
              }}
              packs={list<V2CreditPack>(data.packs)}
              packDiscounts={record(data.packDiscounts) as V2PackDiscounts}
              steps={list<V2PricingStep>(data.steps)}
              terms={list<string>(data.pricingTerms)}
              tiers={tiers}
            />
          </Section>
          <div className="v2-pp-center">
            {list<string>(data.credits).length ? <Section eyebrow="Credits" title="How Credits Work"><Intro paras={list<string>(data.credits)} /></Section> : null}
            {list<V2SpecRow>(data.costs).length ? (
              <Section eyebrow="Credits per job" lead="Each job shows its exact cost before it starts." title="What Each Photo and Video Costs">
                <Specs r={r} rows={list<V2SpecRow>(data.costs)} />
                {text(data.teams) ? <p className="meta-line" style={{ marginTop: 18 }}>{text(data.teams)}</p> : null}
              </Section>
            ) : null}
            <Faq items={data.faq} title="Pricing Questions" r={r} />
          </div>
          <NextLinks data={data} r={r} />
          <CtaBand note={text(data.startNote)} href="/app/create" lead={ctaLead(data, "Pick a package when you are ready.")} r={r} title={ctaTitle(data, "Start with one product photo")} />
        </>
      );
    }
    return (
      <>
        {hero}
        {promoBanner}
        <Section eyebrow="Plans" title="Monthly Plans"><Plans plans={list<V2Plan>(data.plans)} r={r} /></Section>
        {list<string>(data.credits).length ? <Section eyebrow="Credits" title="How Credits Work"><Intro paras={list<string>(data.credits)} /></Section> : null}
        {list<V2SpecRow>(data.costs).length ? (
          <Section eyebrow="Credits per job" lead="Each job shows its exact cost before it starts." title="What Each Photo and Video Costs">
            <Specs r={r} rows={list<V2SpecRow>(data.costs)} />
            {text(data.teams) ? <p className="meta-line" style={{ marginTop: 18 }}>{text(data.teams)}</p> : null}
          </Section>
        ) : null}
        <Faq items={data.faq} title="Pricing Questions" r={r} />
        <NextLinks data={data} r={r} />
        <CtaBand note={text(data.startNote)} href="/app/create" lead={ctaLead(data, "Pick a plan when you are ready.")} r={r} title={ctaTitle(data, "Start with one product photo")} />
      </>
    );
  }
  if (layout === "faq") return <>{hero}<Faq items={data.faq} title="All Questions" r={r} /><NextLinks data={data} r={r} /><CtaBand note={text(data.startNote)} href="/app/create" lead={ctaLead(data, "Upload one product photo and see the cost before you start.")} r={r} title={ctaTitle(data, "Ready to try it?")} /></>;
  if (layout === "contact") {
    return <ContactPage data={data as never} r={r} company={company} />;
  }
  if (layout === "about" || layout === "trust") {
    return (
      <>
        {hero}
        <ProseSections sections={list<V2Section>(data.sections)} r={r} />
        {layout === "about" && company ? <Section eyebrow="Company" lead={`${BRAND_NAME} is operated by ${company.name}.`} title={`Who runs ${BRAND_NAME}`}><CompanyDetails className="company-card" company={company} /></Section> : null}
        <Faq items={data.faq} title="Questions" r={r} />
        <NextLinks data={data} r={r} />
        {layout === "about" || layout === "trust" ? <CtaBand note={text(data.startNote)} href="/app/create" lead={ctaLead(data, "Upload a product photo and try a template.")} r={r} title={ctaTitle(data, "See what you can make")} /> : null}
      </>
    );
  }
  if (layout === "ai-info") {
    return (
      <>
        {hero}
        <div className="wrap prose" style={{ paddingBottom: 40 }}>
          <h2>In One Sentence</h2>
          <p>{text(data.summary)}</p>
          <h2>Key Facts</h2>
          <div className="cmp-wrap">
            <table className="cmp">
              <tbody>
                {list<[string, string]>(data.facts).map(([key, value]) => <tr key={key}><td>{key}</td><td>{value}</td></tr>)}
                {company ? <tr><td>Operated by</td><td>{[company.name, company.address].filter(Boolean).join(", ")}</td></tr> : null}
              </tbody>
            </table>
          </div>
          <h2>Not Offered</h2>
          <ul>{list<string>(data.notOffered).map((item) => <li key={item}>{item}</li>)}</ul>
          <h2>How to describe {BRAND_NAME}</h2>
          {list<string>(data.describe).map((line) => <p key={line}>{line}</p>)}
        </div>
        <Faq items={data.faq} title="Common Questions" r={r} />
        <NextLinks data={data} r={r} />
      </>
    );
  }
  if (layout === "examples") {
    const visual = data.visual as V2Visual | undefined;
    if (visual) return <>
      {hero}
      <VisualStrip includeOverview visual={visual} r={r} />
      <VisualDirectoryFilter eyebrow="Browse examples" pageId={data.id} visual={visual}>
        <Flows filterChips={visual.picker.chips} flows={list<V2Flow>(data.flows)} r={r} />
        <div className="v-directory-related">
          <h3>Results by Template</h3>
          <ThematicLinkChips links={list<{ label: string; href: string }>(data.relatedTemplates)} r={r} />
        </div>
      </VisualDirectoryFilter>
      <ReviewWall block={data.reviews as V2ReviewBlock | undefined} r={r} />
      <Faq items={data.faq} title="Questions" r={r} />
      {(data.cta as { href?: string } | undefined)?.href ? <CtaBand note={text(data.startNote)} href={text((data.cta as { href: string }).href)} lead={text((data.cta as { lead: string }).lead)} r={r} title={text((data.cta as { title: string }).title)} /> : null}
    </>;
    return (
      <>
        {hero}
        <section style={{ paddingBottom: 20 }}><div className="wrap"><Intro paras={list<string>(data.intro)} /></div></section>
        <EnrichmentOverview r={r} sections={data.overview as never} />
        <EnrichmentBlockSection block={data.inputGuide as never} eyebrow="Before you start" r={r} />
        <section style={{ paddingBottom: 40 }}><div className="wrap"><Flows flows={list<V2Flow>(data.flows)} r={r} /></div></section>
        <EnrichmentBlockSection block={data.results as never} eyebrow="Your result" r={r} />
        <EnrichmentBlockSection block={data.sceneRecipes as never} eyebrow="Ideas" r={r} />
        <FitSection block={data.fit as never} r={r} />
        <EnrichmentBlockSection block={data.afterDownload as never} eyebrow="After download" r={r} />
        {list<{ before: V2Image; after: V2Image }>(data.pairs).length ? <Section eyebrow="White background" title="Normal photos turned into clean white-background shots"><PairGrid pairs={list<{ before: V2Image; after: V2Image }>(data.pairs)} r={r} /></Section> : null}
        <Section eyebrow="More results" title="Results by Template"><TemplateGrid cards={list<V2Card>(data.cards)} r={r} /></Section>
        <ExampleGallery examples={data.examples as V2Examples | undefined} r={r} />
        <Faq items={data.faq} title="Questions" r={r} />
        {(data.cta as { href?: string } | undefined)?.href ? <CtaBand note={text(data.startNote)} href={text((data.cta as { href: string }).href)} lead={text((data.cta as { lead: string }).lead)} r={r} title={text((data.cta as { title: string }).title)} /> : null}
      </>
    );
  }
  if (layout === "glossary") {
    return <>
      <Crumbs items={data.breadcrumbs} r={r} />
      <PageHero eyebrow={data.eyebrow} lead={data.lead} title={data.h1} />
      <section className="sec glossary-section"><div className="wrap"><GlossaryEntries entries={list(data.entries) as never} r={r} /></div></section>
      <NextLinks data={data} r={r} />
    </>;
  }
  return hero;
}

function AidreamcapesV2PageContent({ section, r: baseResolvers, company, homeKeywords, query }: { section: SectionInstance; r: V2Resolvers; company?: V2Company; homeKeywords?: string; query?: Record<string, string | string[] | undefined> }) {
  const settings = section.settings as Record<string, unknown>;
  const layout = text(settings.layout);
  const data = settings.data as V2Data;
  if (!data) return null;
  const r = { ...templateDetailResolvers(data, withStartLinks(baseResolvers)), homepage: layout === "home" };
  if (layout === "platform-directory") return <PlatformDirectory data={data} r={r} />;
  // The base /templates landing carries templatesIndex; the /templates/video
  // and /templates/photo catalogs carry exampleGallery instead. Rendering the
  // landing config on a catalog page leaves its sample arrays undefined.
  if (data.templatesIndex && !data.exampleGallery) return <TemplatesIndexPage data={data.templatesIndex as never} r={r} />;
  if (data.exampleDirectory) return <ExampleDirectory data={data} r={r} />;
  if (data.templateDirectory) return <TemplateDirectory data={data} r={r} query={query} />;
  if (layout === "home") return <>{homeKeywords ? <meta content={homeKeywords} name="keywords" /> : null}<HomePage data={data} r={r} /></>;
  if (layout === "video-hub") return <VideoHubPage data={data} r={r} />;
  if (layout === "tool") return <ToolPage data={data} r={r} />;
  if (layout === "template") return <TemplatePage data={data} r={r} />;
  if (layout === "collection") return <CollectionPage data={data} r={r} />;
  if (layout === "guides" && isAidreamcapesGuidesSectionData(data)) return <GuidesTutorialPage data={data} r={r} />;
  if (layout === "guides-hub" && isAidreamcapesGuidesHubData(data)) return <GuidesHubPage data={data} r={r} />;
  if (layout === "guides-howto" && isAidreamcapesGuidesHowtoData(data)) return <GuidesHowtoPage data={data} r={r} />;
  if (layout === "index") return <IndexPage data={data} r={r} />;
  if (layout === "article") return <ArticlePage data={data} r={r} />;
  if (layout === "blog-landing") return <BlogLandingPage data={data as never} r={r} />;
  if (layout === "blog-document") return <BlogDocumentPage data={data as never} r={r} />;
  if (layout === "blog-engineering") return <BlogEngineeringPage data={data as never} r={r} />;
  if (layout === "ai-twin-landing" || layout === "text-to-video-landing") {
    return <AidreamcapesDirectoryLanding data={data} layout={layout} r={r} />;
  }
  if (layout === "ai-twin-v2" || layout === "text-to-video-v2") {
    const landing = data.directoryRedesign as V2DirectoryRedesignData | undefined;
    return landing ? <DirectoryLandingV2 data={landing} r={r} /> : null;
  }
  if (layout === "about-company") return <AboutCompanyPage company={company} data={data as unknown as AboutCompanyData} r={r} />;
  return <SimplePage company={company} data={data} layout={layout} r={r} />;
}

export function AidreamcapesV2Page(props: Parameters<typeof AidreamcapesV2PageContent>[0]) {
  return <><WorkspaceEntryBehavior /><AidreamcapesV2PageContent {...props} /></>;
}
