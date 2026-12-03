import { cleanupGroups } from "./drawing";
import type { LayoutPlaceholderKind } from "./media-placeholders";
import { newId } from "./model";
import type { Deck, Slide, SlideObject } from "./model";
import { objectMotionKey } from "./slide-motion";

type MasterRole = "static" | LayoutPlaceholderKind;
const MAX_SLIDE_OBJECTS = 1_000;
const MAX_DECK_OBJECTS = 10_000;

interface MasterObjectLink {
  masterSlideId: string;
  sourceObjectId: string;
  role: MasterRole;
  sourceLocked?: boolean;
}

function readLink(object: SlideObject): MasterObjectLink | undefined {
  const value = object.metadata.slideMaster;
  if (!value || typeof value !== "object" || Array.isArray(value)) return;
  const link = value as Partial<MasterObjectLink>;
  if (
    typeof link.masterSlideId !== "string" ||
    typeof link.sourceObjectId !== "string" ||
    (link.role !== "static" &&
      link.role !== "title" &&
      link.role !== "text" &&
      link.role !== "photo" &&
      link.role !== "video")
  )
    return;
  return {
    masterSlideId: link.masterSlideId,
    sourceObjectId: link.sourceObjectId,
    role: link.role,
    ...(link.sourceLocked === true && { sourceLocked: true }),
  };
}

function slotKind(object: SlideObject): LayoutPlaceholderKind | undefined {
  const kind = object.metadata.layoutPlaceholder;
  if (object.type === "text") {
    if (kind === "title" || kind === "text") return kind;
    const name = object.name.trim().toLowerCase();
    if (["title", "slide title"].includes(name)) return "title";
    if (["body", "body text"].includes(name)) return "text";
  }
  if (object.type === "shape") {
    const media = object.metadata.mediaPlaceholder;
    if (media === "photo" || media === "video") return media;
  }
  return undefined;
}

function matchesSlot(
  object: SlideObject,
  kind: LayoutPlaceholderKind,
): boolean {
  if (kind === "title" || kind === "text") return object.type === "text";
  return (
    slotKind(object) === kind ||
    (kind === "photo" ? object.type === "figure" : object.type === "video")
  );
}

function slotHasContent(object: SlideObject): boolean {
  if (object.type === "text") return !!object.text.trim();
  return object.type === "figure" || object.type === "video";
}

/** Ordinary slides contain complete snapshots when their master is unavailable. */
export function detachSlideMasterObject(object: SlideObject): void {
  const link = readLink(object);
  if (link?.role === "static") object.locked = link.sourceLocked ?? false;
  if (link && link.role !== "static" && slotHasContent(object))
    object.metadata.layoutPlaceholder = link.role;
  delete object.metadata.slideMaster;
}

export function detachSlideMaster(slide: Slide): void {
  delete slide.masterSlideId;
  for (const object of slide.objects) detachSlideMasterObject(object);
}

export function slideMasterOptions(deck: Deck, slideId: string): Slide[] {
  if (deck.slides.some((slide) => slide.masterSlideId === slideId)) return [];
  return deck.slides.filter(
    (slide) => slide.id !== slideId && !slide.masterSlideId,
  );
}

function inheritedObject(
  master: Slide,
  source: SlideObject,
  role: MasterRole,
  previous?: SlideObject,
): SlideObject {
  const copy =
    previous && role !== "static" ? previous : structuredClone(source);
  if (role === "static" || !previous) {
    copy.id = previous?.id ?? newId();
    delete copy.groupId;
    copy.locked = role === "static";
  }
  if (role === "static") copy.metadata.motionOrigin = objectMotionKey(source);
  if (role !== "static") {
    if (!previous && copy.type === "text") {
      copy.text = "";
      delete copy.textStyles;
    }
    // Media fills retain this association while dropping their prompt metadata.
    if (copy.type === "text" || copy.type === "shape")
      copy.metadata.layoutPlaceholder = role;
    copy.transform = { ...source.transform };
  }
  copy.metadata.slideMaster = {
    masterSlideId: master.id,
    sourceObjectId: source.id,
    role,
    ...(role === "static" && source.locked && { sourceLocked: true }),
  } satisfies MasterObjectLink;
  return copy;
}

function localSlotKind(object: SlideObject): LayoutPlaceholderKind | undefined {
  const kind = slotKind(object);
  if (kind) return kind;
  if (object.type === "figure" && object.metadata.layoutPlaceholder === "photo")
    return "photo";
  if (object.type === "video" && object.metadata.layoutPlaceholder === "video")
    return "video";
  return undefined;
}

function assetId(object: SlideObject): string | undefined {
  if (object.type === "figure" || object.type === "video")
    return object.assetId;
  return undefined;
}

function releaseAsset(object: SlideObject, released: Set<string>) {
  const id = assetId(object);
  if (id) released.add(id);
}

function removeReleasedAssets(deck: Deck, released: Set<string>) {
  if (!released.size) return;
  for (const slide of deck.slides)
    for (const object of slide.objects)
      if (object.type === "figure" || object.type === "video")
        released.delete(object.assetId);
  if (released.size)
    deck.assets = deck.assets.filter((asset) => !released.has(asset.id));
}

function checkObjectCapacity(slide: Slide, deckObjectCount: number) {
  if (slide.objects.length > MAX_SLIDE_OBJECTS)
    throw new Error(
      `The master layout would put more than 1,000 objects on “${slide.title || "Untitled slide"}”.`,
    );
  if (deckObjectCount > MAX_DECK_OBJECTS)
    throw new Error(
      "The master layout would put more than 10,000 objects in this presentation.",
    );
}

function syncSlide(target: Slide, master: Slide, released: Set<string>) {
  const links = new Map<string, SlideObject>();
  const localSlots = new Map<LayoutPlaceholderKind, SlideObject[]>();
  for (const object of target.objects) {
    const link = readLink(object);
    if (link?.masterSlideId === master.id) {
      if (!links.has(link.sourceObjectId))
        links.set(link.sourceObjectId, object);
    } else {
      if (link) detachSlideMasterObject(object);
      const slot = localSlotKind(object);
      if (slot) {
        if (!localSlots.has(slot)) localSlots.set(slot, []);
        localSlots.get(slot)!.push(object);
      }
    }
  }

  const sourceObjects = new Map(
    master.objects.map((object) => [object.id, object]),
  );
  const claimed = new Set<string>();
  const inherited: SlideObject[] = [];
  for (const source of master.objects) {
    const frameId = source.metadata.mediaPlaceholderFor;
    // Imported layouts can have separate artwork for a media prompt. Linked
    // placeholders use the native prompt so artwork never blocks filling them.
    const frame =
      typeof frameId === "string" ? sourceObjects.get(frameId) : undefined;
    if (frame && (slotKind(frame) === "photo" || slotKind(frame) === "video"))
      continue;
    const role = slotKind(source) ?? "static";
    let previous = links.get(source.id);
    if (
      previous &&
      (readLink(previous)?.role !== role ||
        (role !== "static" && !matchesSlot(previous, role)))
    )
      previous = undefined;
    if (role !== "static") previous ??= localSlots.get(role)?.shift();
    if (previous) {
      claimed.add(previous.id);
      if (role === "static" && assetId(previous) !== assetId(source))
        releaseAsset(previous, released);
    }
    inherited.push(inheritedObject(master, source, role, previous));
  }

  const local: SlideObject[] = [];
  for (const object of target.objects) {
    if (claimed.has(object.id)) continue;
    const link = readLink(object);
    if (link && links.get(link.sourceObjectId) === object) {
      if (link.role === "static" || !slotHasContent(object)) {
        releaseAsset(object, released);
        continue;
      }
    }
    if (link) detachSlideMasterObject(object);
    const frameId = object.metadata.mediaPlaceholderFor;
    if (typeof frameId === "string" && claimed.has(frameId)) continue;
    local.push(object);
  }
  target.background = master.background;
  target.objects = [...inherited, ...local];
  cleanupGroups(target.objects);
}

/** Materialize a master change in the same edit/undo transaction as its source. */
export function synchronizeSlideMasters(deck: Deck, previous?: Deck): void {
  const linked = deck.slides.filter((slide) => slide.masterSlideId);
  if (!linked.length && !previous?.slides.some((slide) => slide.masterSlideId))
    return;
  const slides = new Map(deck.slides.map((slide) => [slide.id, slide]));
  const linkedIds = new Set(linked.map((slide) => slide.id));
  const released = new Set<string>();
  for (const former of previous?.slides ?? []) {
    const target = slides.get(former.id);
    if (former.masterSlideId && target && !target.masterSlideId)
      detachSlideMaster(target);
  }
  if (!linked.length) return;
  // Unlinked slides occupy a fixed portion of the archive object budget.
  let objectCount = 0;
  for (const slide of deck.slides) {
    if (linkedIds.has(slide.id)) continue;
    objectCount += slide.objects.length;
    checkObjectCapacity(slide, objectCount);
  }
  for (const target of linked) {
    const master = slides.get(target.masterSlideId!);
    if (!master || linkedIds.has(master.id)) detachSlideMaster(target);
    else syncSlide(target, master, released);
    objectCount += target.objects.length;
    checkObjectCapacity(target, objectCount);
  }
  removeReleasedAssets(deck, released);
}

export function setSlideMaster(
  deck: Deck,
  slideId: string,
  masterSlideId?: string,
): void {
  const slide = deck.slides.find((candidate) => candidate.id === slideId);
  if (!slide) throw new Error("This slide is no longer available.");
  if (slide.masterSlideId === masterSlideId) return;
  if (!masterSlideId) {
    detachSlideMaster(slide);
    return;
  }
  const master = slideMasterOptions(deck, slideId).find(
    (option) => option.id === masterSlideId,
  );
  if (!master)
    throw new Error("Choose an independent master slide in this presentation.");

  const released = new Set<string>();
  const linked = structuredClone(slide);
  if (linked.masterSlideId) {
    linked.objects = linked.objects.filter((object) => {
      const link = readLink(object);
      if (!link || (link.role !== "static" && slotHasContent(object)))
        return true;
      releaseAsset(object, released);
      return false;
    });
    detachSlideMaster(linked);
  }
  linked.masterSlideId = master.id;
  syncSlide(linked, master, released);
  const objectCount = deck.slides.reduce(
    (total, candidate) =>
      total + (candidate === slide ? linked : candidate).objects.length,
    0,
  );
  checkObjectCapacity(linked, objectCount);
  Object.assign(slide, linked);
  removeReleasedAssets(deck, released);
}
