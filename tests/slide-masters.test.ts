import { describe, expect, it } from "vitest";
import { cloneObjectsWithGroups, shapeFromDrag } from "../src/lib/drawing";
import {
  createLayoutPlaceholder,
  fillMediaPlaceholder,
} from "../src/lib/media-placeholders";
import {
  createBlankSlide,
  createDemoDeck,
  newId,
  validateDeck,
} from "../src/lib/model";
import type { FigureObject, TextObject } from "../src/lib/model";
import { buildDeckArchive, readDeckArchive } from "../src/lib/persistence";
import { objectMotionKey } from "../src/lib/slide-motion";
import {
  setSlideMaster,
  slideMasterOptions,
  synchronizeSlideMasters,
} from "../src/lib/slide-masters";

function figure(name: string, assetId: string): FigureObject {
  return {
    id: newId(),
    type: "figure",
    name,
    assetId,
    alt: name,
    transform: { x: 40, y: 40, width: 120, height: 80, rotation: 0 },
    opacity: 1,
    visible: true,
    locked: false,
    metadata: {},
  };
}

function presentation() {
  const deck = createDemoDeck();
  const master = { ...createBlankSlide(), title: "Lab master" };
  const target = {
    ...createBlankSlide(),
    title: "Results",
    notes: "Keep these notes",
  };
  const other = { ...createBlankSlide(), title: "Other" };
  deck.slides = [master, target, other];
  const logo = figure("Lab logo", deck.assets[0].id);
  const title = createLayoutPlaceholder(deck, "title") as TextObject;
  title.text = "Example title on master";
  const photo = createLayoutPlaceholder(deck, "photo");
  const footer = shapeFromDrag("rect", { x: 50, y: 800 }, { x: 1550, y: 850 });
  footer.name = "Lab footer";
  master.objects = [logo, footer, title, photo];
  const localTitle = {
    ...structuredClone(title),
    id: newId(),
    name: "Title",
    text: "Measured results",
    metadata: {},
  };
  const localArrow = shapeFromDrag(
    "arrow",
    { x: 130, y: 200 },
    { x: 230, y: 280 },
  );
  target.objects = [localTitle, localArrow];
  return {
    deck,
    master,
    target,
    other,
    logo,
    title,
    footer,
    photo,
    localTitle,
    localArrow,
  };
}

describe("linked slide masters", () => {
  it("shares branding and positions across slides while keeping filled content and notes", () => {
    const {
      deck,
      master,
      target,
      other,
      logo,
      title,
      photo,
      localTitle,
      localArrow,
    } = presentation();
    setSlideMaster(deck, target.id, master.id);
    setSlideMaster(deck, other.id, master.id);
    const artwork = target.objects.find((object) => object.name === logo.name)!;
    expect(artwork).toMatchObject({ locked: true, transform: logo.transform });
    expect(artwork.id).not.toBe(logo.id);
    expect(objectMotionKey(artwork)).toBe(objectMotionKey(logo));
    expect(
      target.objects.find((object) => object.id === localTitle.id),
    ).toMatchObject({ text: localTitle.text, transform: title.transform });
    expect(
      other.objects.find((object) => object.type === "text"),
    ).toMatchObject({ text: "" });
    expect(target.notes).toBe("Keep these notes");
    expect(target.objects).toContainEqual(localArrow);

    const spectrum = { ...deck.assets[0], id: newId(), name: "spectrum.svg" };
    deck.assets.push(spectrum);
    const image = figure("Measured spectrum", spectrum.id);
    image.crop = { x: 0.1, y: 0, width: 0.8, height: 1 };
    const targetPhoto = target.objects.find(
      (object) => object.name === photo.name,
    )!;
    fillMediaPlaceholder(target, targetPhoto.id, image);
    master.background = "#ddeeff";
    logo.transform.x = 70;
    title.transform.y = 300;
    photo.transform.width = 480;
    synchronizeSlideMasters(deck);
    expect([target.background, other.background]).toEqual([
      master.background,
      master.background,
    ]);
    expect(
      target.objects.find((object) => object.id === artwork.id)?.transform,
    ).toEqual(logo.transform);
    expect(
      target.objects.find((object) => object.id === localTitle.id),
    ).toMatchObject({ text: "Measured results", transform: title.transform });
    expect(
      target.objects.find((object) => object.id === image.id),
    ).toMatchObject({
      crop: image.crop,
      assetId: image.assetId,
      transform: photo.transform,
    });
    expect(
      other.objects.find((object) => object.name === photo.name)?.transform,
    ).toEqual(photo.transform);
    expect(validateDeck(deck).slides[1]).toMatchObject({
      masterSlideId: master.id,
    });

    master.objects = master.objects.filter(
      (object) => object !== logo && object !== photo,
    );
    synchronizeSlideMasters(deck);
    expect(target.objects.some((object) => object.id === artwork.id)).toBe(
      false,
    );
    expect(
      target.objects.find((object) => object.id === image.id)?.metadata,
    ).not.toHaveProperty("slideMaster");
    expect(other.objects.some((object) => object.name === photo.name)).toBe(
      false,
    );
    expect(deck.assets).toEqual([spectrum]);
  });

  it("keeps duplicate links independent, disallows chains, and detaches when their source is removed", () => {
    const { deck, master, target, other, localTitle, logo } = presentation();
    setSlideMaster(deck, target.id, master.id);
    const duplicate = {
      ...structuredClone(target),
      id: newId(),
      objects: cloneObjectsWithGroups(target.objects),
    };
    deck.slides.push(duplicate);
    expect(slideMasterOptions(deck, master.id)).toEqual([]);
    expect(() => setSlideMaster(deck, other.id, target.id)).toThrow(
      "independent master",
    );
    expect(() => setSlideMaster(deck, master.id, other.id)).toThrow(
      "independent master",
    );
    const duplicateLogo = duplicate.objects.find(
      (object) => object.name === logo.name,
    )!;
    logo.transform.y += 10;
    synchronizeSlideMasters(deck);
    expect(
      duplicate.objects.find((object) => object.id === duplicateLogo.id)
        ?.transform.y,
    ).toBe(logo.transform.y);

    const replacement = createLayoutPlaceholder(deck, "title");
    replacement.transform.x = 230;
    other.objects = [replacement];
    setSlideMaster(deck, target.id, other.id);
    expect(target.objects.some((object) => object.name === logo.name)).toBe(
      false,
    );
    expect(
      target.objects.find((object) => object.id === localTitle.id),
    ).toMatchObject({
      text: localTitle.text,
      transform: replacement.transform,
    });

    deck.slides = deck.slides.filter((slide) => slide !== master);
    synchronizeSlideMasters(deck);
    expect(duplicate.masterSlideId).toBeUndefined();
    const detachedLogo = duplicate.objects.find(
      (object) => object.id === duplicateLogo.id,
    );
    expect(detachedLogo).toMatchObject({
      locked: false,
      transform: logo.transform,
    });
    expect(detachedLogo?.metadata).not.toHaveProperty("slideMaster");
    expect(deck.assets.some((asset) => asset.id === logo.assetId)).toBe(true);
    expect(() => validateDeck(deck)).not.toThrow();
  });

  it("reopens linked masters from native files while older slides remain independent", async () => {
    const { deck, master, target, logo } = presentation();
    master.objects = master.objects.filter((object) => object !== logo);
    deck.assets = [];
    const original = await readDeckArchive(await buildDeckArchive(deck));
    expect(original.slides.every((slide) => !("masterSlideId" in slide))).toBe(
      true,
    );
    setSlideMaster(deck, target.id, master.id);
    const reopened = await readDeckArchive(await buildDeckArchive(deck));
    expect(reopened.slides).toEqual(deck.slides);
    const [source, follower] = reopened.slides;
    source.background = "#112233";
    synchronizeSlideMasters(reopened);
    expect(follower).toMatchObject({
      masterSlideId: source.id,
      background: source.background,
    });
  });

  it("rejects an over-capacity master without losing existing slide content", () => {
    const { deck, master, target } = presentation();
    const decoration = shapeFromDrag("rect", { x: 0, y: 0 }, { x: 32, y: 24 });
    master.objects = Array.from({ length: 998 }, () => ({
      ...decoration,
      id: newId(),
    }));
    setSlideMaster(deck, target.id, master.id);
    expect(target.objects).toHaveLength(1_000);
    const grown = structuredClone(deck);
    grown.slides[0].objects.push({ ...decoration, id: newId() });
    expect(() => synchronizeSlideMasters(grown, deck)).toThrow(
      "more than 1,000 objects",
    );
    expect(target.objects).toHaveLength(1_000);

    const unattached = createBlankSlide();
    unattached.objects = Array.from({ length: 3 }, () => ({
      ...decoration,
      id: newId(),
    }));
    deck.slides.push(unattached);
    const before = structuredClone(unattached);
    expect(() => setSlideMaster(deck, unattached.id, master.id)).toThrow(
      "more than 1,000 objects",
    );
    expect(unattached).toEqual(before);
  });
});
