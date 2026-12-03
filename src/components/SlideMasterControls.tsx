import type { Deck, Slide } from "../lib/model";
import { slideMasterOptions } from "../lib/slide-masters";

export function SlideMasterControls({
  deck,
  slide,
  onChange,
  disabled = false,
}: {
  deck: Deck;
  slide: Slide;
  onChange: (masterSlideId?: string) => void;
  disabled?: boolean;
}) {
  const followers = deck.slides.filter(
    (candidate) => candidate.masterSlideId === slide.id,
  ).length;
  const options = slideMasterOptions(deck, slide.id);
  return (
    <div className="inspector-section">
      <div className="section-label">MASTER LAYOUT</div>
      {followers ? (
        <p className="field-hint">
          This slide sets the layout for {followers}{" "}
          {followers === 1 ? "linked slide" : "linked slides"}. Insert
          placeholders to give each linked slide its own text and media.
        </p>
      ) : (
        <>
          <label className="field">
            <span>Linked master</span>
            <select
              aria-label="Linked master"
              value={slide.masterSlideId ?? ""}
              disabled={disabled || (!options.length && !slide.masterSlideId)}
              onChange={(event) => onChange(event.target.value || undefined)}
            >
              <option value="">None</option>
              {options.map((option) => (
                <option key={option.id} value={option.id}>
                  {deck.slides.indexOf(option) + 1}.{" "}
                  {option.title || "Untitled slide"}
                </option>
              ))}
            </select>
          </label>
          <p className="field-hint">
            {slide.masterSlideId
              ? "Edit shared artwork and placeholder positions on the master. Each slide keeps its own filled content. Choose None to keep this layout as an independent slide."
              : "Choose a slide to share its background, artwork, and placeholder positions."}
          </p>
        </>
      )}
    </div>
  );
}
