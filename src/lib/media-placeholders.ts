import { cleanupGroups, isObjectLocked } from "./drawing";
import { getDeckTheme } from "./deck-themes";
import { newId } from "./model";
import type {
  Asset,
  Deck,
  FigureCrop,
  FigureObject,
  ShapeObject,
  Slide,
  SlideObject,
  TextObject,
  VideoObject,
} from "./model";

export type MediaPlaceholderKind = "photo" | "video";
export type LayoutPlaceholderKind = "title" | "text" | MediaPlaceholderKind;

const layoutPlaceholders = {
  title: { name: "Title placeholder", prompt: "Add a title" },
  text: { name: "Text placeholder", prompt: "Add text" },
  photo: { name: "Photo placeholder", prompt: "Add a photo" },
  video: { name: "Video placeholder", prompt: "Add a video" },
} as const;

export function createLayoutPlaceholder(
  deck: Deck,
  kind: LayoutPlaceholderKind,
): TextObject | ShapeObject {
  const { width: pageWidth, height: pageHeight } = deck.slideSize;
  const palette = getDeckTheme(deck)?.palette;
  const isText = kind === "title" || kind === "text";
  const fontSize = Math.min(
    500,
    Math.max(
      4,
      Math.round(
        Math.min(pageWidth, pageHeight) * (kind === "title" ? 0.06 : 0.038),
      ),
    ),
  );
  const mediaHeight = Math.min(pageHeight * 0.3, pageWidth * 0.44 * (9 / 16));
  const width = isText
    ? pageWidth * (kind === "title" ? 0.84 : 0.38)
    : mediaHeight * (16 / 9);
  const height = isText
    ? Math.max(fontSize * 1.4, pageHeight * (kind === "title" ? 0.1 : 0.16))
    : mediaHeight;
  const base = {
    id: newId(),
    name: layoutPlaceholders[kind].name,
    transform: {
      x: isText ? pageWidth * 0.08 : pageWidth * 0.71 - width / 2,
      y: pageHeight * { title: 0.08, text: 0.26, photo: 0.24, video: 0.6 }[kind],
      width,
      height,
      rotation: 0,
    },
    opacity: 1,
    visible: true,
    locked: false,
    metadata: { layoutPlaceholder: kind },
  };
  if (isText)
    return {
      ...base,
      type: "text",
      text: "",
      fontFamily: deck.theme.fontFamily,
      fontFamilySource: "deck",
      fontSize,
      fontWeight: kind === "title" ? 700 : 400,
      color: palette?.ink ?? "#17263c",
      align: "left",
    };

  return {
    ...base,
    type: "shape",
    metadata: { ...base.metadata, mediaPlaceholder: kind },
    shape: "rect",
    fill: palette?.surface ?? "#f1f4f7",
    stroke: palette?.muted ?? "#657489",
    strokeWidth: Math.min(12, Math.max(1, pageHeight / 400)),
    strokeStyle: "dashed",
  };
}

/** Prompts are editor UI and stay separate from the slide's source content. */
export function layoutPlaceholderPrompt(
  object: SlideObject,
): string | undefined {
  const kind = object.metadata.layoutPlaceholder;
  if (object.type === "text" && (kind === "title" || kind === "text"))
    return layoutPlaceholders[kind].prompt;
  if (
    object.type === "shape" &&
    (kind === "photo" || kind === "video") &&
    object.metadata.mediaPlaceholder === kind
  )
    return layoutPlaceholders[kind].prompt;
  return undefined;
}

export function isUnfilledLayoutPlaceholder(object: SlideObject): boolean {
  return (
    layoutPlaceholderPrompt(object) !== undefined &&
    (object.type !== "text" || !object.text.trim())
  );
}

function placeholderIsLocked(slide: Slide, frame: ShapeObject): boolean {
  return (
    isObjectLocked(frame, slide.objects) ||
    slide.objects.some(
      (object) =>
        object.metadata.mediaPlaceholderFor === frame.id &&
        isObjectLocked(object, slide.objects),
    )
  );
}

/** Labels and icons select the same slot as its frame. Ambiguous selections
 * retain the normal free placement behavior of the media import tools. */
export function selectedMediaPlaceholder(
  slide: Slide,
  selected: readonly string[],
  kind: MediaPlaceholderKind,
): ShapeObject | undefined {
  if (!selected.length) return;
  const frames = new Set<string>();
  for (const id of selected) {
    const object = slide.objects.find((candidate) => candidate.id === id);
    if (!object) return;
    const frameId =
      object.metadata.mediaPlaceholderFor ??
      (object.type === "shape" && object.metadata.mediaPlaceholder === kind
        ? object.id
        : undefined);
    if (typeof frameId !== "string") return;
    frames.add(frameId);
  }
  if (frames.size !== 1) return;
  const frame = slide.objects.find((object) => frames.has(object.id));
  return frame?.type === "shape" &&
    frame.metadata.mediaPlaceholder === kind &&
    !placeholderIsLocked(slide, frame)
    ? frame
    : undefined;
}

/** A reversible centered crop fills the frame without distorting the image. */
export function mediaPlaceholderCrop(
  frame: ShapeObject,
  asset: Pick<Asset, "width" | "height">,
): FigureCrop {
  const sourceRatio = asset.width / asset.height;
  const frameRatio = frame.transform.width / frame.transform.height;
  const width = Math.min(1, frameRatio / sourceRatio);
  const height = Math.min(1, sourceRatio / frameRatio);
  return { x: (1 - width) / 2, y: (1 - height) / 2, width, height };
}

/** Replace a slot in place, retaining its layer, geometry and animation. */
export function fillMediaPlaceholder(
  slide: Slide,
  frameId: string,
  media: FigureObject | VideoObject,
): void {
  const frame = slide.objects.find((object) => object.id === frameId);
  const kind = media.type === "figure" ? "photo" : "video";
  if (
    frame?.type !== "shape" ||
    frame.metadata.mediaPlaceholder !== kind ||
    placeholderIsLocked(slide, frame)
  )
    throw new Error("The selected media placeholder changed. Select it again.");
  media.transform = { ...frame.transform };
  media.opacity = frame.opacity;
  media.visible = frame.visible;
  media.locked = frame.locked;
  media.metadata = { ...frame.metadata, ...media.metadata };
  delete media.metadata.mediaPlaceholder;
  delete media.metadata.layoutPlaceholder;
  if (frame.groupId) media.groupId = frame.groupId;
  if (frame.build) media.build = { ...frame.build };
  slide.objects = slide.objects
    .filter((object) => object.metadata.mediaPlaceholderFor !== frameId)
    .map((object) => (object.id === frameId ? media : object));
  cleanupGroups(slide.objects);
}
