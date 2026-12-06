import type { ReactNode } from "react";

export function IconButton({
  title,
  onClick,
  children,
  disabled = false,
  active = false,
  ariaLabel,
}: {
  title: string;
  onClick: () => void;
  children: ReactNode;
  disabled?: boolean;
  active?: boolean;
  ariaLabel?: string;
}) {
  return (
    <button
      className={`icon-button ${active ? "active" : ""}`}
      title={title}
      aria-label={ariaLabel ?? title}
      onClick={onClick}
      disabled={disabled}
    >
      {children}
    </button>
  );
}
