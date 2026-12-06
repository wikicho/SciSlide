// @vitest-environment jsdom
import { expect, it } from "vitest";
import { createAiHost } from "../desktop/ai.mjs";
import { prepareAISlides } from "../src/components/AIDraftDialog";
import {
  aiSlideContext,
  createAISlides,
  validateAIDraft,
} from "../src/lib/ai-draft";
import { createDemoDeck, validateDeck } from "../src/lib/model";

// Opt in explicitly: this uses the installed CLI's login, network and account.
it.skipIf(process.env.SCISLIDE_TEST_CODEX_LIVE !== "1")(
  "generates and prepares editable slides through the installed Codex CLI",
  async () => {
    const host = createAiHost();
    try {
      const { providers } = await host.detectAi();
      const codex = providers.find((provider) => provider.id === "codex");
      if (!codex)
        throw new Error("Codex was missing from the detected providers");
      expect(codex.available, codex.reason).toBe(true);
      expect(codex.version).toBeTruthy();

      const deck = createDemoDeck();
      const result = await host.generateAi({
        jobId: "codex-live-smoke",
        provider: "codex",
        prompt:
          "뉴턴의 제2법칙을 처음 배우는 대학생을 위한 슬라이드 2장을 한국어로 작성하세요. " +
          "각 슬라이드에 짧은 핵심 요점과 발표자 노트를 쓰고, 적어도 한 장에 F=ma 수식을 포함하세요. " +
          "외부 자료나 도구는 사용하지 마세요.",
        slideCount: 2,
        context: aiSlideContext(deck, deck.slides[0]),
      });
      expect(result.provider).toBe("codex");
      expect(result.version).toBe(codex.version);
      const draft = validateAIDraft(result.text, 2);
      expect(draft.slides.every((slide) => slide.notes.length > 0)).toBe(true);
      expect(draft.slides.some((slide) => /[가-힣]/.test(slide.title))).toBe(
        true,
      );

      // Use the same schema, editable-object conversion and real MathJax
      // preflight as the dialog, then validate the resulting presentation.
      const slides = await prepareAISlides(
        createAISlides(draft, deck, "codex"),
        deck,
      );
      expect(slides).toHaveLength(2);
      expect(
        slides.some((slide) =>
          slide.objects.some((object) => object.type === "equation"),
        ),
      ).toBe(true);
      const inserted = validateDeck({
        ...deck,
        slides: [deck.slides[0], ...slides, ...deck.slides.slice(1)],
      });
      expect(inserted.slides).toHaveLength(deck.slides.length + 2);
    } finally {
      await host.cancelAllAi();
    }
  },
  240_000,
);
