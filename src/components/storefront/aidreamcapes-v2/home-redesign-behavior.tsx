"use client";

import { useEffect } from "react";

/** Presentation-only scene explorer filters. All actor cards are SSR output;
 * this only toggles which already-rendered cards are visible. */
export function HomeRedesignBehavior() {
  useEffect(() => {
    const root = document.querySelector<HTMLElement>("[data-hr-scene-root]");
    if (!root) return;
    const cards = Array.from(root.querySelectorAll<HTMLElement>("[data-hr-actor-card]"));
    const zoneButtons = Array.from(root.querySelectorAll<HTMLButtonElement>("[data-hr-zone]"));
    const roomButtons = Array.from(root.querySelectorAll<HTMLButtonElement>("[data-hr-room]"));
    const count = root.querySelector<HTMLElement>("[data-hr-count]");
    const empty = root.querySelector<HTMLElement>("[data-hr-empty]");
    let zone = "all";
    let room = "all";

    const apply = () => {
      let shown = 0;
      cards.forEach((card) => {
        const zones = (card.dataset.hrZoneCard ?? "").split("|").filter(Boolean);
        const rooms = (card.dataset.hrRoomsCard ?? "").split("|").filter(Boolean);
        const matched = (zone === "all" || zones.includes(zone)) && (room === "all" || rooms.includes(room));
        card.hidden = !matched;
        if (matched) shown += 1;
      });
      zoneButtons.forEach((button) => {
        const active = button.dataset.hrZone === zone;
        button.setAttribute("aria-pressed", String(active));
        button.classList.toggle("is-active", active);
      });
      roomButtons.forEach((button) => {
        const active = button.dataset.hrRoom === room;
        button.setAttribute("aria-pressed", String(active));
        button.classList.toggle("is-active", active);
      });
      if (count) count.textContent = `${shown} featured actor${shown === 1 ? "" : "s"}`;
      if (empty) empty.hidden = shown !== 0;
    };

    const onZoneClick = (event: Event) => {
      zone = (event.currentTarget as HTMLButtonElement).dataset.hrZone ?? "all";
      apply();
    };
    const onRoomClick = (event: Event) => {
      room = (event.currentTarget as HTMLButtonElement).dataset.hrRoom ?? "all";
      apply();
    };
    zoneButtons.forEach((button) => button.addEventListener("click", onZoneClick));
    roomButtons.forEach((button) => button.addEventListener("click", onRoomClick));
    apply();
    return () => {
      zoneButtons.forEach((button) => button.removeEventListener("click", onZoneClick));
      roomButtons.forEach((button) => button.removeEventListener("click", onRoomClick));
    };
  }, []);

  return null;
}
