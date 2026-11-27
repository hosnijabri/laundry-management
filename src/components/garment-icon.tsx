// Simple line icons for garment types (lucide has no trousers/dress/suit glyphs).
const PATHS: Record<string, string> = {
  shirt: "M8 3l-4 3 2 4 2-1v12h8V9l2 1 2-4-4-3c-.5 1.5-2 2.5-4 2.5S8.5 4.5 8 3z M12 5.5V21 M10 8.5h.01 M10 12h.01",
  tshirt: "M8 3L3 6l2 4 3-1v12h8V9l3 1 2-4-5-3c-.5 1.5-2 2.5-4 2.5S8.5 4.5 8 3z",
  trousers: "M7 3h10l1 18h-4l-2-11-2 11H6L7 3z M7 6h10",
  suit: "M8 3L4 6v15h6l2-9 2 9h6V6l-4-3 M8 3l4 7 4-7 M12 10v11 M7 14h2",
  dress: "M9 3h6l-1 5 5 13H5l5-13-1-5z M9.5 8h5",
  jacket: "M8 3L4 6l1 15h5V9 M16 3l4 3-1 15h-5V9 M8 3l2 6h4l2-6 M8 3h8",
  coat: "M8 3L4 6l1 15h14l1-15-4-3 M8 3l4 6 4-6 M12 9v12 M10 13h.01 M10 17h.01",
  jebba: "M9 3h6l2 3 3 1-1 4-2-1 1 11H6l1-11-2 1-1-4 3-1 2-3z M12 6v15 M10 9h4",
  duvet: "M3 7h18v12H3z M3 11h18 M7 7V5h10v2",
  curtain: "M3 3h18 M5 3v18 M19 3v18 M5 3c3 4 4 10 2 18 M19 3c-3 4-4 10-2 18",
  carpet: "M4 5h16v14H4z M7 8h10v8H7z M4 5V3 M8 5V3 M12 5V3 M16 5V3 M20 5V3 M4 21v-2 M8 21v-2 M12 21v-2 M16 21v-2 M20 21v-2",
  generic: "M6 4h12l2 4-3 2v10H7V10L4 8l2-4z",
};

export const GARMENT_ICONS = Object.keys(PATHS);

export function GarmentIcon({ name, className = "size-7" }: { name: string; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d={PATHS[name] ?? PATHS.generic} />
    </svg>
  );
}
