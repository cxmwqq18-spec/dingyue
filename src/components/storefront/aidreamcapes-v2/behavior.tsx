"use client";

// Presentation-only behaviour for Aidreamcapes.com v2 pages (reviewed: no network
// requests, no data loading). All menu links and template cards are server-rendered;
// this only opens/closes menus and hides/shows already-rendered cards.
import { useEffect } from "react";

export function AidreamcapesV2MenuBehavior() {
  useEffect(() => {
    const root = document.querySelector<HTMLElement>(".adc2");
    if (!root) return;
    const nav = root.querySelector<HTMLElement>("#adc2-main-nav");
    const items = Array.from(root.querySelectorAll<HTMLElement>(".nav-item"));
    const desk = window.matchMedia("(min-width:981px)");
    const timers = new WeakMap<HTMLElement, number>();
    const setOpen = (item: HTMLElement, open: boolean, pin = false) => {
      window.clearTimeout(timers.get(item));
      item.classList.toggle("open", open);
      item.dataset.pinned = open && pin ? "1" : "";
      item.querySelector(".nav-btn")?.setAttribute("aria-expanded", String(open));
    };
    const closeAll = (except?: HTMLElement) => items.forEach((item) => { if (item !== except) setOpen(item, false); });
    const cleanups: Array<() => void> = [];
    items.forEach((item) => {
      const button = item.querySelector<HTMLElement>(".nav-btn");
      if (!button) return;
      const onClick = (event: Event) => {
        event.stopPropagation();
        if (item.classList.contains("open") && item.dataset.pinned === "1") setOpen(item, false);
        else { closeAll(item); setOpen(item, true, true); }
      };
      const onEnter = () => {
        if (!desk.matches) return;
        window.clearTimeout(timers.get(item));
        if (!item.classList.contains("open")) { closeAll(item); setOpen(item, true); }
      };
      const onLeave = () => {
        if (!desk.matches || item.dataset.pinned === "1") return;
        window.clearTimeout(timers.get(item));
        timers.set(item, window.setTimeout(() => setOpen(item, false), 350));
      };
      button.addEventListener("click", onClick);
      item.addEventListener("mouseenter", onEnter);
      item.addEventListener("mouseleave", onLeave);
      cleanups.push(() => {
        button.removeEventListener("click", onClick);
        item.removeEventListener("mouseenter", onEnter);
        item.removeEventListener("mouseleave", onLeave);
      });
    });
    const onDocClick = (event: Event) => { if (!(event.target as HTMLElement | null)?.closest(".panel")) closeAll(); };
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") closeAll(); };
    document.addEventListener("click", onDocClick);
    document.addEventListener("keydown", onKey);
    const toggle = root.querySelector<HTMLElement>("#adc2-menu-toggle");
    const onToggle = (event: Event) => {
      event.stopPropagation();
      const show = !nav?.classList.contains("show");
      nav?.classList.toggle("show", show);
      toggle?.setAttribute("aria-expanded", String(show));
    };
    toggle?.addEventListener("click", onToggle);
    return () => {
      cleanups.forEach((fn) => fn());
      document.removeEventListener("click", onDocClick);
      document.removeEventListener("keydown", onKey);
      toggle?.removeEventListener("click", onToggle);
    };
  }, []);
  return null;
}

export function AidreamcapesV2TemplateFilters() {
  useEffect(() => {
    const filters = document.getElementById("adc2-tpl-filters");
    const grid = document.getElementById("adc2-tpl-grid");
    if (!filters || !grid) return;
    const state: Record<string, string> = { type: "all", ind: "all", plat: "all" };
    const params = new URLSearchParams(window.location.search);
    (["type", "ind", "plat"] as const).forEach((key) => { const value = params.get(key); if (value) state[key] = value; });
    const cards = Array.from(grid.querySelectorAll<HTMLElement>(".tc"));
    const count = document.getElementById("adc2-tpl-count");
    const empty = document.getElementById("adc2-tpl-empty");
    const apply = () => {
      let shown = 0;
      cards.forEach((card) => {
        const ok = (state.type === "all" || card.dataset.type === state.type)
          && (state.ind === "all" || ` ${card.dataset.ind ?? ""} `.includes(` ${state.ind} `))
          && (state.plat === "all" || ` ${card.dataset.plat ?? ""} `.includes(` ${state.plat} `));
        card.hidden = !ok;
        if (ok) shown += 1;
      });
      filters.querySelectorAll<HTMLElement>(".chip").forEach((chip) => {
        chip.setAttribute("aria-pressed", String(state[chip.dataset.k ?? ""] === chip.dataset.v));
      });
      if (count) count.textContent = `Showing ${shown} of ${cards.length} templates`;
      if (empty) empty.hidden = shown > 0;
    };
    const onClick = (event: Event) => {
      const chip = (event.target as HTMLElement | null)?.closest<HTMLElement>(".chip");
      if (!chip?.dataset.k || !chip.dataset.v) return;
      state[chip.dataset.k] = chip.dataset.v;
      apply();
    };
    filters.addEventListener("click", onClick);
    apply();
    return () => filters.removeEventListener("click", onClick);
  }, []);
  return null;
}

export function AidreamcapesV2ActorFilters() {
  useEffect(() => {
    const root = document.querySelector<HTMLElement>(".actor-directory-shell");
    if (!root) return;
    const controls = Array.from(root.querySelectorAll<HTMLSelectElement>(".actor-filter-control"));
    const cards = Array.from(root.querySelectorAll<HTMLElement>(".actor-card"));
    const hubButtons = Array.from(document.querySelectorAll<HTMLButtonElement>("[data-actor-hub]"));
    const hubJumps = Array.from(document.querySelectorAll<HTMLElement>("[data-actor-hub-jump]"));
    const search = root.querySelector<HTMLInputElement>("[data-actor-search]");
    const count = root.querySelector<HTMLElement>(".actor-filter-count");
    let activeHub = "all";
    const apply = () => {
      const state = Object.fromEntries(controls.map((control) => [control.dataset.actorFilter ?? "", control.value]));
      const needle = (search?.value ?? "").trim().toLowerCase();
      let shown = 0;
      cards.forEach((card) => {
        const hubOk = activeHub === "all" || `|${card.dataset.hubs ?? ""}|`.includes(`|${activeHub}|`);
        const searchOk = !needle || (card.dataset.name ?? "").toLowerCase().includes(needle);
        const selectOk = Object.entries(state).every(([key, value]) => {
          if (!value) return true;
          if (key === "category") return ` ${card.dataset.categories ?? ""} `.includes(` ${value} `);
          return card.dataset[key] === value;
        });
        const matches = hubOk && searchOk && selectOk;
        card.hidden = !matches;
        if (matches) shown += 1;
      });
      hubButtons.forEach((button) => {
        const on = (button.dataset.actorHub ?? "all") === activeHub;
        button.classList.toggle("is-active", on);
        button.setAttribute("aria-pressed", String(on));
      });
      if (count) count.textContent = `${shown} actor${shown === 1 ? "" : "s"}`;
    };
    controls.forEach((control) => control.addEventListener("change", apply));
    const onSearch = () => apply();
    search?.addEventListener("input", onSearch);
    const onHubClick = (event: Event) => {
      const button = event.currentTarget as HTMLButtonElement;
      activeHub = button.dataset.actorHub ?? "all";
      apply();
    };
    const onJumpClick = (event: Event) => {
      const jump = event.currentTarget as HTMLElement;
      activeHub = jump.dataset.actorHubJump ?? "all";
      apply();
    };
    hubButtons.forEach((button) => button.addEventListener("click", onHubClick));
    hubJumps.forEach((jump) => jump.addEventListener("click", onJumpClick));
    apply();
    return () => {
      controls.forEach((control) => control.removeEventListener("change", apply));
      search?.removeEventListener("input", onSearch);
      hubButtons.forEach((button) => button.removeEventListener("click", onHubClick));
      hubJumps.forEach((jump) => jump.removeEventListener("click", onJumpClick));
    };
  }, []);
  return null;
}

// Public actor detail scene switcher: every scene image and thumbnail is SSR
// rendered; this only toggles hidden state and the inert workspace entry payload.
export function AidreamcapesV2ActorScenes() {
  useEffect(() => {
    const roots = Array.from(document.querySelectorAll<HTMLElement>("[data-actor-scene-detail]"));
    const cleanups: Array<() => void> = [];
    const initialLook = new URLSearchParams(window.location.search).get("actorLook");
    roots.forEach((root) => {
      const options = Array.from(root.querySelectorAll<HTMLButtonElement>("[data-actor-scene-option]"));
      const images = Array.from(root.querySelectorAll<HTMLElement>("[data-actor-scene-image]"));
      const counter = root.querySelector<HTMLElement>("[data-actor-scene-counter]");
      const badge = root.querySelector<HTMLElement>("[data-actor-scene-badge]");
      const section = root.closest("section");
      const cta = section?.querySelector<HTMLAnchorElement>("a[data-actor-workspace-entry]") ?? document.querySelector<HTMLAnchorElement>("a[data-actor-workspace-entry]");
      const apply = (lookId: string) => {
        const selectedIndex = options.findIndex((option) => option.dataset.lookId === lookId);
        if (selectedIndex < 0) return;
        const selected = options[selectedIndex];
        root.dataset.selectedLook = lookId;
        images.forEach((image) => { image.hidden = image.dataset.lookId !== lookId; });
        options.forEach((option, index) => {
          option.setAttribute("aria-pressed", String(index === selectedIndex));
          option.classList.toggle("is-selected", index === selectedIndex);
        });
        if (counter) counter.textContent = `${selected.dataset.label ?? ""} · ${selectedIndex + 1} / ${options.length}`;
        if (badge) badge.hidden = selected.dataset.default !== "true";
        if (cta) {
          try {
            const entry = JSON.parse(cta.dataset.workspaceEntry ?? "{}") as { query?: Record<string, string> };
            const query = { ...(entry.query ?? {}) };
            if (selected.dataset.default === "true") delete query.actorLook;
            else query.actorLook = lookId;
            cta.dataset.workspaceEntry = JSON.stringify({ ...entry, query });
          } catch { /* keep the server-rendered entry when storage is unavailable */ }
        }
      };
      const handlers = options.map((option) => {
        const handler = () => apply(option.dataset.lookId ?? "");
        option.addEventListener("click", handler);
        return () => option.removeEventListener("click", handler);
      });
      if (initialLook && options.some((option) => option.dataset.lookId === initialLook)) apply(initialLook);
      cleanups.push(() => handlers.forEach((remove) => remove()));
    });
    return () => cleanups.forEach((cleanup) => cleanup());
  }, []);
  return null;
}

// The actor/scene panel is a plain GET form. This only combines already-rendered
// radio choices into the prompt query value; it never loads public data.
export function AidreamcapesV2ActorScenePicker() {
  useEffect(() => {
    const roots = Array.from(document.querySelectorAll<HTMLElement>("[data-actor-scene-picker]"));
    const cleanups: Array<() => void> = [];
    roots.forEach((root) => {
      const form = root.querySelector<HTMLFormElement>("form");
      const prompt = form?.querySelector<HTMLInputElement>('input[name="prompt"]');
      const actor = form?.querySelector<HTMLInputElement>('input[name="actor"]');
      const scene = form?.querySelector<HTMLInputElement>('input[name="scene"]');
      const pagePrompt = form?.dataset.pagePrompt;
      const apply = () => {
        const selectedActor = root.querySelector<HTMLInputElement>('input[type="radio"][name^="actor-choice-"]:checked');
        const selectedScene = root.querySelector<HTMLInputElement>('input[type="radio"][name^="scene-choice-"]:checked');
        const sceneValue = selectedScene?.value ?? "";
        const template = selectedActor?.dataset.actorPrompt ?? "";
        if (prompt && !pagePrompt && template) prompt.value = template.replaceAll("{{scene}}", sceneValue);
        if (actor && selectedActor) actor.value = selectedActor.value;
        if (scene && selectedScene) scene.value = selectedScene.value;
      };
      root.addEventListener("change", apply);
      apply();
      cleanups.push(() => root.removeEventListener("change", apply));
    });
    return () => cleanups.forEach((cleanup) => cleanup());
  }, []);
  return null;
}

export function AidreamcapesV2HeroTabs() {
  useEffect(() => {
    const box = document.getElementById("adc2-home-maker");
    if (!box) return;
    const tabs = Array.from(box.querySelectorAll<HTMLElement>("[data-mode]"));
    const panes = Array.from(box.querySelectorAll<HTMLElement>("[data-pane]"));
    const handlers = tabs.map((tab) => {
      const handler = () => {
        tabs.forEach((item) => item.setAttribute("aria-selected", String(item === tab)));
        panes.forEach((pane) => { pane.hidden = pane.dataset.pane !== tab.dataset.mode; });
      };
      tab.addEventListener("click", handler);
      return () => tab.removeEventListener("click", handler);
    });
    return () => handlers.forEach((fn) => fn());
  }, []);
  return null;
}

// Presentation-only behaviour for the video hub: start-mode tabs, the 8-tool
// filter, the first-6 FAQ reveal and the sample-plan dialog. Every panel,
// card, question and plan is server-rendered; this only toggles visibility.
export function AidreamcapesV2VideoHubBehavior() {
  useEffect(() => {
    const root = document.querySelector<HTMLElement>(".adc2") ?? document;
    const cleanups: Array<() => void> = [];

    const maker = root.querySelector<HTMLElement>("#adc2-video-hub-maker");
    if (maker) {
      const tabs = Array.from(maker.querySelectorAll<HTMLButtonElement>("[data-vh-tab]"));
      const panes = Array.from(maker.querySelectorAll<HTMLElement>("[data-vh-pane]"));
      const select = (id: string) => {
        tabs.forEach((tab) => {
          const on = tab.dataset.vhTab === id;
          tab.classList.toggle("active", on);
          tab.setAttribute("aria-selected", String(on));
        });
        panes.forEach((pane) => { pane.hidden = pane.dataset.vhPane !== id; });
      };
      tabs.forEach((tab) => {
        const handler = () => { if (tab.dataset.vhTab) select(tab.dataset.vhTab); };
        tab.addEventListener("click", handler);
        cleanups.push(() => tab.removeEventListener("click", handler));
      });
    }

    const filterBar = root.querySelector<HTMLElement>("#adc2-vh-tool-filters");
    if (filterBar) {
      const buttons = Array.from(filterBar.querySelectorAll<HTMLButtonElement>("[data-vh-filter]"));
      const cards = Array.from(root.querySelectorAll<HTMLElement>("[data-vh-card]"));
      const apply = (value: string) => {
        cards.forEach((card) => { card.hidden = value !== "all" && card.dataset.vhCat !== value; });
        buttons.forEach((button) => {
          const on = button.dataset.vhFilter === value;
          button.classList.toggle("active", on);
          button.setAttribute("aria-pressed", String(on));
        });
      };
      buttons.forEach((button) => {
        const handler = () => apply(button.dataset.vhFilter || "all");
        button.addEventListener("click", handler);
        cleanups.push(() => button.removeEventListener("click", handler));
      });
    }

    const faqButton = root.querySelector<HTMLButtonElement>("[data-vh-faq-toggle]");
    if (faqButton) {
      const qa = faqButton.closest(".qa");
      const extras = qa ? Array.from(qa.querySelectorAll<HTMLDetailsElement>("details[data-vh-faq-extra]")) : [];
      const total = faqButton.dataset.vhFaqTotal || String(qa?.querySelectorAll("details").length ?? 6);
      const hidden = faqButton.dataset.vhFaqHidden || String(extras.length);
      const handler = () => {
        const expanded = faqButton.getAttribute("aria-expanded") === "true";
        const next = !expanded;
        extras.forEach((details) => details.classList.toggle("rd-faq-hidden", !next));
        faqButton.setAttribute("aria-expanded", String(next));
        faqButton.textContent = next ? "Show fewer questions ▴" : `Show all ${total} questions (${hidden} more) ▾`;
      };
      faqButton.addEventListener("click", handler);
      cleanups.push(() => faqButton.removeEventListener("click", handler));
    }

    const modal = root.querySelector<HTMLElement>("[data-vh-spec-modal]");
    if (modal) {
      const panes = Array.from(modal.querySelectorAll<HTMLElement>("[data-vh-spec-pane]"));
      const toolIdAliases: Record<string, string> = {
        "spokesperson-video": "spokesperson-videos",
        "product-video": "product-videos",
        "before-after-video": "before-after-videos"
      };
      const canonicalToolId = (id: string | undefined) => (id ? toolIdAliases[id] ?? id : "");
      let lastTrigger: HTMLElement | null = null;
      const stopVideo = () => {
        panes.forEach((pane) => {
          const video = pane.querySelector<HTMLVideoElement>("video[data-vh-player]");
          if (video) {
            video.pause();
            video.removeAttribute("src");
            video.load();
            video.remove();
          }
          pane.classList.remove("is-playing");
          const poster = pane.querySelector<HTMLElement>(".rd-modal-preview img");
          if (poster) poster.style.removeProperty("display");
        });
      };
      const close = () => {
        if (!modal.classList.contains("open")) return;
        stopVideo();
        modal.classList.remove("open");
        modal.setAttribute("aria-hidden", "true");
        document.documentElement.style.removeProperty("overflow");
        if (lastTrigger?.isConnected) lastTrigger.focus();
      };
      const mountVideo = (pane: HTMLElement) => {
        const preview = pane.querySelector<HTMLElement>(".rd-modal-preview");
        const src = pane.dataset.vhVideoSrc;
        if (!preview || !src) return;
        const posterImg = preview.querySelector<HTMLElement>("img");
        if (posterImg) posterImg.style.display = "none";
        const video = document.createElement("video");
        video.className = "vh-spec-video";
        video.dataset.vhPlayer = "true";
        video.controls = true;
        video.playsInline = true;
        video.preload = "metadata";
        video.src = src;
        if (pane.dataset.vhVideoPoster) video.poster = pane.dataset.vhVideoPoster;
        video.setAttribute("aria-label", pane.dataset.vhVideoName || "Sample video");
        preview.appendChild(video);
        pane.classList.add("is-playing");
        const play = () => {
          const promise = video.play();
          if (promise && typeof promise.catch === "function") {
            promise.catch(() => {
              video.muted = true;
              video.play().catch(() => undefined);
            });
          }
        };
        play();
      };
      const open = (id: string, trigger: HTMLElement) => {
        const wanted = canonicalToolId(id);
        const target = panes.find((pane) => canonicalToolId(pane.dataset.vhSpecPane) === wanted);
        if (!target) return;
        stopVideo();
        panes.forEach((pane) => { pane.hidden = pane !== target; });
        lastTrigger = trigger;
        modal.classList.add("open");
        modal.setAttribute("aria-hidden", "false");
        document.documentElement.style.overflow = "hidden";
        mountVideo(target);
        target.querySelector<HTMLElement>("[data-vh-spec-close]")?.focus();
      };
      const onClick = (event: MouseEvent) => {
        if (!(event.target instanceof Element)) return;
        const opener = event.target.closest<HTMLElement>("[data-vh-spec]");
        if (opener) {
          event.preventDefault();
          if (opener.dataset.vhSpec) open(opener.dataset.vhSpec, opener);
          return;
        }
        if (event.target.closest("[data-vh-spec-close]") || event.target === modal) close();
      };
      const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") close(); };
      document.addEventListener("click", onClick);
      document.addEventListener("keydown", onKey);
      cleanups.push(() => {
        stopVideo();
        document.removeEventListener("click", onClick);
        document.removeEventListener("keydown", onKey);
        document.documentElement.style.removeProperty("overflow");
      });
    }

    return () => cleanups.forEach((cleanup) => cleanup());
  }, []);
  return null;
}
