import type { Deck, Slide } from "../lib/model";

export function BackupSlideControls({
  deck,
  slide,
  onJump,
}: {
  deck: Deck;
  slide: Slide;
  onJump: (id: string | null) => void;
}) {
  const backups = deck.slides.flatMap((item, index) =>
    item.audienceUse === "backup" ? [{ item, number: index + 1 }] : [],
  );
  if (!backups.length) return null;
  return (
    <div className="backup-slide-controls">
      <select
        aria-label="Jump to backup slide"
        value={slide.audienceUse === "backup" ? slide.id : ""}
        onChange={(event) => {
          if (event.target.value) onJump(event.target.value);
        }}
      >
        <option value="" disabled>
          Backup slides
        </option>
        {backups.map(({ item, number }) => (
          <option key={item.id} value={item.id}>
            {number}. {item.title || "Untitled slide"}
          </option>
        ))}
      </select>
      {slide.audienceUse === "backup" && (
        <button type="button" onClick={() => onJump(null)}>
          Return to main
        </button>
      )}
    </div>
  );
}
