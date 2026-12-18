import type { ActorAsset, ActorLook } from "./types";

const LOOK_ID_RE = /^[a-z0-9][a-z0-9-]{0,80}$/i;

export function isValidActorLookId(value: unknown): value is string {
  return typeof value === "string" && LOOK_ID_RE.test(value);
}

/** Synthesizes the single default look for legacy flat actor records. */
function legacyLook(actor: ActorAsset): ActorLook {
  return {
    lookId: actor.actorId,
    label: actor.scene || "Default",
    scene: actor.scene || "Default",
    imageUrl: actor.imageUrl,
    portraitFallbackUrl: actor.portraitFallbackUrl,
    isDefault: true,
    order: 0,
    ...(actor.style ? { style: actor.style } : {}),
    ...(actor.description ? { description: actor.description } : {}),
    ...(actor.action ? { action: actor.action } : {}),
    ...(actor.ambient ? { ambient: actor.ambient } : {}),
    ...(actor.portraitPrompt ? { portraitPrompt: actor.portraitPrompt } : {})
  };
}

/** Returns a normalized, stably ordered look list (always at least one). */
export function actorLooks(actor: ActorAsset | null | undefined): ActorLook[] {
  if (!actor) return [];
  const raw = Array.isArray(actor.scenes) ? actor.scenes.filter((item): item is ActorLook => Boolean(item && typeof item === "object")) : [];
  if (!raw.length) return [legacyLook(actor)];
  const sorted = raw
    .map((item, index) => ({ ...item, lookId: typeof item.lookId === "string" ? item.lookId : actor.actorId, label: item.label || item.scene || `Scene ${index + 1}`, scene: item.scene || item.label || "Default", order: Number.isFinite(item.order) ? item.order : index }))
    .sort((left, right) => left.order - right.order);
  const seen = new Set<string>();
  const unique = sorted.filter((item) => {
    if (!item.lookId || seen.has(item.lookId)) return false;
    seen.add(item.lookId);
    return true;
  });
  if (!unique.length) return [legacyLook(actor)];
  let defaultIndex = unique.findIndex((item) => item.isDefault === true);
  if (defaultIndex < 0) defaultIndex = 0;
  return unique.map((item, index) => ({ ...item, isDefault: index === defaultIndex }));
}

export function actorDefaultLook(actor: ActorAsset | null | undefined): ActorLook | undefined {
  return actorLooks(actor).find((item) => item.isDefault) ?? actorLooks(actor)[0];
}

/**
 * Resolves a requested look id. An absent/empty id selects the default look;
 * an explicitly unknown id returns undefined so callers can reject it.
 */
export function resolveActorLook(actor: ActorAsset | null | undefined, lookId?: string | null): ActorLook | undefined {
  const looks = actorLooks(actor);
  if (!looks.length) return undefined;
  const requested = typeof lookId === "string" ? lookId.trim() : "";
  if (!requested) return looks.find((item) => item.isDefault) ?? looks[0];
  return looks.find((item) => item.lookId === requested);
}

export function resolveActorLookImage(actor: ActorAsset, lookId?: string | null): string {
  return resolveActorLook(actor, lookId)?.imageUrl ?? actor.imageUrl;
}

export function resolveActorLookFallbackImage(actor: ActorAsset, lookId?: string | null): string {
  const look = resolveActorLook(actor, lookId);
  return look?.portraitFallbackUrl ?? look?.imageUrl ?? actor.portraitFallbackUrl ?? actor.imageUrl;
}

/** Keeps legacy top-level fields in sync with the default look and fills scenes. */
export function normalizeActor(actor: ActorAsset): ActorAsset {
  const looks = actorLooks(actor).map((look) => ({
    ...look,
    label: look.label || look.scene || "Default",
    scene: look.scene || look.label || "Default",
    imageUrl: look.imageUrl || actor.imageUrl,
    portraitFallbackUrl: look.portraitFallbackUrl ?? (look.imageUrl === actor.imageUrl ? actor.portraitFallbackUrl : undefined)
  }));
  const def = looks.find((item) => item.isDefault) ?? looks[0];
  return {
    ...actor,
    imageUrl: def.imageUrl || actor.imageUrl,
    portraitFallbackUrl: def.portraitFallbackUrl ?? actor.portraitFallbackUrl,
    scene: def.scene ?? actor.scene,
    ...(def.style !== undefined ? { style: def.style } : actor.style !== undefined ? { style: actor.style } : {}),
    ...(def.description !== undefined ? { description: def.description } : actor.description !== undefined ? { description: actor.description } : {}),
    ...(def.action !== undefined ? { action: def.action } : actor.action !== undefined ? { action: actor.action } : {}),
    ...(def.ambient !== undefined ? { ambient: def.ambient } : actor.ambient !== undefined ? { ambient: actor.ambient } : {}),
    ...(def.portraitPrompt !== undefined ? { portraitPrompt: def.portraitPrompt } : actor.portraitPrompt !== undefined ? { portraitPrompt: actor.portraitPrompt } : {}),
    scenes: looks
  };
}

/** Searchable text for actor cards: includes every scene label. */
export function actorSearchText(actor: ActorAsset): string {
  return [actor.name, actor.genderLabel, actor.ageRange, actor.scene, actor.style, actor.description, actor.category, actor.talent, actor.bio, ...(actor.goodAt ?? []), actor.voice?.label, ...actorLooks(actor).flatMap((look) => [look.label, look.scene, look.style, look.description])]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

export function actorAllSceneNames(actor: ActorAsset): string[] {
  return Array.from(new Set(actorLooks(actor).flatMap((look) => [look.scene, look.label]).filter(Boolean)));
}
