import type { Deck, Slide } from "./model";

export interface AIDraftApplication {
  slides: Slide[];
  deckId: string;
  anchorId: string;
  fingerprint: string;
}

export function aiAnchorFingerprint(deck: Deck, slide: Slide): string {
  return JSON.stringify({ slide, theme: deck.theme, size: deck.slideSize });
}
