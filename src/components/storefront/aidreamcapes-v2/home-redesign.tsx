import { WorkspaceEntryLink } from "@/components/aidreamcapes-workspace/entry-link";
import { AidreamcapesPackageCards } from "./package-cards";
import { Faq, Img } from "./parts";
import { AidreamcapesV2PricingSection } from "./pricing";
import { PublicActorSceneModal, type PublicActorScene } from "./public-actor-scenes";
import { Adc2VideoPreview } from "./video-preview-card";
import { HomeRedesignBehavior } from "./home-redesign-behavior";
import type { HomeRedesignData } from "./home-redesign-types";
import type { V2Faq, V2Image, V2Resolvers, V2Video } from "./types";

type Props = { data: { faq?: V2Faq[]; h1?: string }; redesign: HomeRedesignData; r: V2Resolvers };

function numberField(value: unknown, fallback: number): number {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

function videoPoster(video: V2Video | undefined): V2Image | undefined {
  return video?.poster?.src ? video.poster : undefined;
}

function HomeVideo({ video, image, label, aspect, eager = false, autoplayOnView = false, r }: {
  video?: V2Video;
  image: V2Image;
  label: string;
  aspect: string;
  eager?: boolean;
  autoplayOnView?: boolean;
  r: V2Resolvers;
}) {
  if (!video?.src) return <Img fallbackAlt={label} image={image} r={r} />;
  const poster = videoPoster(video) ?? image;
  return (
    <Adc2VideoPreview
      ariaLabel={video.name || label}
      autoplayOnView={autoplayOnView}
      forceAspectRatio={aspect}
      media={{
        src: r.asset(video.src),
        previewSrc: video.previewSrc ? r.asset(video.previewSrc) : undefined,
        poster: r.asset(poster.src),
        width: video.width,
        height: video.height,
        duration: video.duration,
        name: video.name || label
      }}
      posterEager={eager}
    />
  );
}

function RelatedIcon({ index }: { index: number }) {
  const paths = [
    "M3 5h18v14H3z M8 10l2.5 2.5L14 9l4 4",
    "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8a7 7 0 0 1 14 0",
    "M4 4h6v6H4z M14 4h6v6h-6z M4 14h6v6H4z M14 14h6v6h-6z",
    "M3 7h18v10H3z M3 11h18 M7 15h3",
    "M5 4h14v16H5z M8 8h8 M8 12h8 M8 16h5",
    "M12 3l2 5 5 2-5 2-2 5-2-5-5-2 5-2z"
  ];
  return <svg aria-hidden="true" className="hr-related-icon" fill="none" height="22" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.7" viewBox="0 0 24 24" width="22"><path d={paths[index % paths.length]} /></svg>;
}

export function HomeRedesign({ data, redesign, r }: Props) {
  const hero = redesign.hero;
  const heroTrust = hero.trust.filter((item) => !item.toLowerCase().includes("exact credit cost"));
  const core = redesign.coreTools;
  const scenes = redesign.scenes;
  const steps = redesign.steps;
  const platforms = redesign.platforms;
  const cases = redesign.cases;
  const whatIs = redesign.whatIs;
  const modalActors: PublicActorScene[] = scenes.actors.map((actor) => ({
    id: actor.id,
    name: actor.name,
    gender: actor.gender,
    age: actor.age,
    style: actor.style,
    use: actor.use,
    detailHref: actor.detailHref,
    createHref: actor.createHref,
    scenes: actor.scenes.map((scene) => ({ id: scene.id, label: scene.label, scene: scene.scene, image: scene.image }))
  }));
  const pricingPackages = r.pricingPackages;
  const tiers = pricingPackages?.tiers ?? [];
  const creditSchedule = {
    photoCredits: numberField(pricingPackages?.creditSchedule?.photoCredits ?? pricingPackages?.photoCredits, 24),
    fifteenSecondVideoCredits: numberField(pricingPackages?.creditSchedule?.fifteenSecondVideoCredits ?? pricingPackages?.fifteenSecondVideoCredits, 60)
  };
  const faqItems = Array.isArray(data.faq) ? data.faq : [];

  return (
    <div className="home-v2 hr-home">
      {/* 1. Hero: three real entry tabs, one before/after preview */}
      <section className="phero hr-hero" id="hr-hero">
        <div className="wrap hr-hero-grid">
          <div className="hr-hero-copy">
            <div className="eyebrow">{hero.eyebrow}</div>
            <h1>{hero.title || data.h1}</h1>
            <p className="lead">{hero.lead}</p>
            <div className="hr-hero-tabs">
              {hero.tabs.map((tab, index) => (
                <input className="hr-hero-radio" defaultChecked={index === 0} id={`hr-hero-mode-${index}`} key={`input-${tab.id}`} name="hr-hero-mode" type="radio" />
              ))}
              <div aria-label="Choose how to start" className="hr-hero-tabbar" role="tablist">
                {hero.tabs.map((tab, index) => (
                  <label className="hr-hero-tab" htmlFor={`hr-hero-mode-${index}`} key={`label-${tab.id}`}>{tab.label}</label>
                ))}
              </div>
              <div className="hr-hero-panels">
                {hero.tabs.map((tab, index) => (
                  <div className="hr-hero-panel" data-hero-panel={String(index)} key={`panel-${tab.id}`}>
                    <div className="hr-hero-input">
                      <span className="hr-hero-input-kicker">{tab.kicker}</span>
                      <p>{tab.prompt}</p>
                      <div className="hr-hero-input-meta"><span>{tab.ratio}</span><span>{tab.clip}</span></div>
                    </div>
                    <div className="hr-hero-cta-row">
                      <WorkspaceEntryLink className="btn btn-grad" href={r.href(tab.ctaHref)}>{tab.ctaLabel} →</WorkspaceEntryLink>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <p className="hr-hero-note">Exact credit cost shown before generating.</p>
            <ul className="hr-hero-trust">{heroTrust.map((item) => <li key={item}>{item}</li>)}</ul>
          </div>
          <div className="hr-hero-art">
            <div className="hr-hero-pair">
              <figure className="hr-hero-before">
                <Img eager fallbackAlt={hero.preview.beforeImage.alt || hero.preview.beforeLabel} image={hero.preview.beforeImage} r={r} />
                <figcaption>{hero.preview.beforeLabel}</figcaption>
              </figure>
              <span aria-hidden="true" className="hr-hero-arrow">→</span>
              <figure className="hr-hero-after">
                <HomeVideo aspect="9 / 16" eager image={hero.preview.afterVideo.poster ?? hero.preview.beforeImage} label={hero.preview.afterLabel} r={r} video={hero.preview.afterVideo} />
                <figcaption>
                  <span>{hero.preview.afterLabel}</span>
                  <b>{hero.preview.afterBadge}</b>
                </figcaption>
              </figure>
            </div>
            <div className="hr-hero-art-note"><span aria-hidden="true">▶</span> Click any preview to play a real site example.</div>
          </div>
        </div>
      </section>

      {/* 2. Core Video Tools */}
      <section className="sec hr-sec" id="hr-core-tools">
        <div className="wrap">
          <div className="sec-head hr-sec-head">
            <div className="eyebrow">{core.eyebrow}</div>
            <h2>{core.title}</h2>
            <p>{core.lead}</p>
          </div>
          <div className="hr-tool-grid">
            {core.items.map((item) => (
              <article className="hr-tool-card" key={item.id}>
                <figure className="hr-tool-media">
                  <HomeVideo aspect="9 / 16" image={item.image} label={item.title} r={r} video={item.video} />
                  <span className="hr-tool-io">{item.io}</span>
                  <span className="hr-tool-duration">{item.duration}</span>
                </figure>
                <div className="hr-tool-copy">
                  <h3>{item.title}</h3>
                  <p>{item.description}</p>
                  <div className="hr-tool-foot">
                    <WorkspaceEntryLink className="hr-text-link" href={r.href(item.href)}>{item.ctaLabel} →</WorkspaceEntryLink>
                  </div>
                </div>
              </article>
            ))}
          </div>
          <div className="hr-dir-strip">
            <p>{core.moreText}</p>
            <div className="hr-dir-links">
              {core.moreLinks.map((link) => <WorkspaceEntryLink className="hr-dir-link" href={r.href(link.href)} key={link.href}>{link.label} →</WorkspaceEntryLink>)}
            </div>
          </div>
        </div>
      </section>

      {/* 3. Scene-First AI actors & product scenes */}
      <section className="sec hr-sec hr-scenes" id="hr-scenes">
        <div className="wrap">
          <div className="sec-head hr-sec-head">
            <div className="eyebrow">{scenes.eyebrow}</div>
            <h2>{scenes.title}</h2>
            <p>{scenes.lead}</p>
          </div>
          <div className="hr-scene-shell" data-hr-scene-root>
            <div className="hr-filter-row" role="group" aria-label="Filter actors by indoor or outdoor">
              <span className="hr-filter-label">Setting</span>
              {scenes.zones.map((zone) => (
                <button aria-pressed={zone.id === "all"} className={zone.id === "all" ? "hr-filter-btn is-active" : "hr-filter-btn"} data-hr-zone={zone.id} key={zone.id} type="button">{zone.label}</button>
              ))}
            </div>
            <div className="hr-filter-row hr-room-row" role="group" aria-label="Filter actors by room">
              <span className="hr-filter-label">Room</span>
              {scenes.rooms.map((room) => (
                <button aria-pressed={room.id === "all"} className={room.id === "all" ? "hr-filter-btn is-active" : "hr-filter-btn"} data-hr-room={room.id} key={room.id} type="button">{room.label}</button>
              ))}
              <span aria-live="polite" className="hr-filter-count" data-hr-count>{scenes.actors.length} featured actors</span>
            </div>
            <div className="hr-actor-grid">
              {scenes.actors.map((actor) => (
                <article className="hr-actor-card" data-hr-actor-card data-hr-rooms-card={actor.rooms.join("|")} data-hr-zone-card={actor.zone} key={actor.id}>
                  <figure className="hr-actor-media">
                    <HomeVideo aspect="9 / 16" autoplayOnView={r.homepage} image={actor.primaryImage} label={`${actor.name} actor video`} r={r} video={actor.video} />
                    {actor.scenes.length > 1 ? <span className="hr-actor-scene-count">{actor.scenes.length} live scenes</span> : null}
                  </figure>
                  <div className="hr-actor-copy">
                    <div className="hr-actor-tags">
                      <span className="hr-actor-tag">{actor.gender}</span>
                      <span className="hr-actor-tag">{actor.age}</span>
                    </div>
                    <h3>{actor.name}</h3>
                    <p className="hr-actor-style">{actor.style}</p>
                    <p className="hr-actor-use">{actor.use}</p>
                    <div className="hr-actor-actions">
                      <button className="hr-scene-btn" data-actor-scene-open={actor.id} type="button">Preview scenes{actor.scenes.length > 1 ? ` (${actor.scenes.length})` : ""}</button>
                      <WorkspaceEntryLink className="hr-actor-link" href={r.href(actor.detailHref)}>Meet {actor.name} →</WorkspaceEntryLink>
                    </div>
                  </div>
                </article>
              ))}
            </div>
            <p className="hr-empty" data-hr-empty hidden>{scenes.emptyText}</p>
            <div className="hr-scene-foot">
              <span>{scenes.libraryNote}</span>
              <WorkspaceEntryLink className="hr-text-link" href={r.href(scenes.libraryHref)}>{scenes.libraryLabel} →</WorkspaceEntryLink>
            </div>
          </div>
        </div>
        <PublicActorSceneModal actors={modalActors} />
        <HomeRedesignBehavior />
      </section>

      {/* 4. How it works */}
      <section className="sec hr-sec hr-steps" id="hr-how-it-works">
        <div className="wrap">
          <div className="sec-head hr-sec-head">
            <div className="eyebrow">{steps.eyebrow}</div>
            <h2>{steps.title}</h2>
            <p>{steps.lead}</p>
          </div>
          <div className="hr-step-grid">
            {steps.items.map((step) => (
              <article className="hr-step-card" key={step.number}>
                <div className="hr-step-media">
                  {step.image ? <Img fallbackAlt={step.title} image={step.image} r={r} /> : null}
                </div>
                <div className="hr-step-copy">
                  <span className="hr-step-num">{step.number}</span>
                  <h3>{step.title}</h3>
                  <p>{step.description}</p>
                </div>
              </article>
            ))}
          </div>
          <div className="hr-step-flow" aria-label="Workspace flow summary">
            {steps.flow.map((item, index) => <span key={item}>{item}{index < steps.flow.length - 1 ? <i aria-hidden="true">→</i> : null}</span>)}
          </div>
        </div>
      </section>

      {/* 5. Platform-native formats */}
      <section className="sec hr-sec" id="hr-platforms">
        <div className="wrap">
          <div className="sec-head hr-sec-head">
            <div className="eyebrow">{platforms.eyebrow}</div>
            <h2>{platforms.title}</h2>
            <p>{platforms.lead}</p>
          </div>
          <div className="hr-platform-grid">
            {platforms.items.map((item) => (
              <article className="hr-platform-card" key={item.id}>
                <figure className="hr-platform-media">
                  <HomeVideo aspect="9 / 16" image={item.image} label={`${item.platform} ${item.title}`} r={r} video={item.video} />
                  <span className="hr-platform-ratio">{item.ratio}</span>
                  <figcaption>{item.title}</figcaption>
                </figure>
                <div className="hr-platform-copy">
                  <div className="hr-platform-name">{item.platform}</div>
                  <p>{item.description}</p>
                  <WorkspaceEntryLink className="hr-text-link" href={r.href(item.href)}>{item.ctaLabel} →</WorkspaceEntryLink>
                </div>
              </article>
            ))}
          </div>
          <div className="hr-industry-row">
            <span className="hr-filter-label">{platforms.industriesLabel}</span>
            <div className="hr-industry-pills">
              {platforms.industries.map((industry) => <WorkspaceEntryLink href={r.href(industry.href)} key={industry.href}>{industry.label}</WorkspaceEntryLink>)}
            </div>
          </div>
        </div>
      </section>

      {/* 6. Seller examples */}
      <section className="sec hr-sec" id="hr-seller-examples">
        <div className="wrap">
          <div className="sec-head hr-sec-head">
            <div className="eyebrow">{cases.eyebrow}</div>
            <h2>{cases.title}</h2>
            <p>{cases.lead}</p>
          </div>
          <div className="hr-case-grid">
            {cases.items.map((item) => (
              <article className="hr-case-card" key={item.id}>
                <figure className="hr-case-media">
                  <HomeVideo aspect="9 / 16" image={item.image} label={item.title} r={r} video={item.video} />
                  <span className="hr-case-tool">{item.tool}</span>
                  <figure className="hr-case-before">
                    <Img fallbackAlt={`${item.title} before`} image={item.beforeImage} r={r} />
                    <figcaption>{item.beforeLabel}</figcaption>
                  </figure>
                  <span className="hr-case-change">Before → After</span>
                </figure>
                <div className="hr-case-copy">
                  <div className="hr-case-shop">{item.shop}</div>
                  <h3>{item.title}</h3>
                  <p>{item.description}</p>
                  {item.href ? <WorkspaceEntryLink className="hr-text-link" href={r.href(item.href)}>{item.hrefLabel || "View example"} →</WorkspaceEntryLink> : null}
                </div>
              </article>
            ))}
          </div>
          <p className="hr-section-more"><WorkspaceEntryLink className="hr-text-link" href={r.href(cases.moreHref)}>{cases.moreLabel} →</WorkspaceEntryLink></p>
        </div>
      </section>

      {/* 7. Pricing */}
      <section className="sec hr-sec" id="pricing">
        <div className="wrap">
          <div className="sec-head hr-sec-head">
            <div className="eyebrow">{redesign.pricing.eyebrow}</div>
            <h2>{redesign.pricing.title}</h2>
            <p>{redesign.pricing.lead}</p>
          </div>
          {tiers.length ? <AidreamcapesPackageCards creditSchedule={creditSchedule} tiers={tiers} /> : <AidreamcapesV2PricingSection r={r} />}
        </div>
      </section>

      {/* 8. What Is AI UGC? */}
      <section className="sec hr-sec hr-what-is" id="home-ai-ugc">
        <div className="wrap">
          <div className="hr-what-grid">
            <div className="hr-what-copy">
              <div className="eyebrow">{whatIs.eyebrow}</div>
              <h2>{whatIs.title}</h2>
              {whatIs.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
            </div>
            <div className="hr-compare-wrap">
              <h3>{whatIs.tableTitle}</h3>
              <div className="hr-compare-scroll">
                <table className="hr-compare">
                  <thead><tr>{whatIs.columns.map((column) => <th key={column} scope="col">{column}</th>)}</tr></thead>
                  <tbody>{whatIs.rows.map((row) => <tr key={row[0]}><td>{row[0]}</td><td>{row[1]}</td><td>{row[2]}</td></tr>)}</tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 9. FAQ: real 18 items, SSR all in native details */}
      <Faq collapsible initialVisible={8} items={faqItems} lead={redesign.faq.lead} openFirst={false} r={r} title={redesign.faq.title} />

      {/* 10. Final CTA + Related Tools */}
      <div className="wrap">
        <section className="cta hr-cta">
          <h2>{redesign.cta.title}</h2>
          <p>{redesign.cta.lead}</p>
          <div className="row">
            <WorkspaceEntryLink className="btn btn-primary" href={r.href(redesign.cta.href)}>{redesign.cta.label} →</WorkspaceEntryLink>
          </div>
          {redesign.cta.note ? <p className="start-note">{redesign.cta.note}</p> : null}
        </section>
      </div>
      <section className="sec hr-sec hr-related" id="hr-related-tools">
        <div className="wrap">
          <div className="sec-head hr-sec-head">
            <div className="eyebrow">{redesign.related.eyebrow}</div>
            <h2>{redesign.related.title}</h2>
            {redesign.related.lead ? <p>{redesign.related.lead}</p> : null}
          </div>
          <div className="hr-related-grid">
            {redesign.related.links.map((link, index) => (
              <WorkspaceEntryLink className="hr-related-card" href={r.href(link.href)} key={link.href}>
                <span className="hr-related-icon-wrap"><RelatedIcon index={index} /></span>
                <span className="hr-related-copy"><b>{link.label}</b><small>{link.description}</small></span>
                <span aria-hidden="true" className="hr-related-arrow">↗</span>
              </WorkspaceEntryLink>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
