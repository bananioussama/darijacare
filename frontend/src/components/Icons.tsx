// Icônes au trait (SVG en ligne, aucune dépendance). Toujours décoratives : le texte voisin
// porte le sens, elles sont donc masquées aux technologies d'assistance.
const PATHS = {
  chat: ["M21 12a8.5 8.5 0 0 1-12.4 7.5L3.5 21l1.4-4.6A8.5 8.5 0 1 1 21 12Z"],
  history: ["M3.5 12a8.5 8.5 0 1 0 2.6-6.1L3.5 8.5", "M3.5 3.5v5h5", "M12 7.5V12l3 2"],
  headset: [
    "M4 14v-2a8 8 0 0 1 16 0v2",
    "M4 14h3v6H5.5A1.5 1.5 0 0 1 4 18.5V14Z",
    "M20 14h-3v6h1.5a1.5 1.5 0 0 0 1.5-1.5V14Z",
  ],
  chart: ["M4 20V11", "M10 20V5", "M16 20v-6", "M21 20H3"],
  database: [
    "M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3Z",
    "M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6",
    "M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3",
  ],
  book: [
    "M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5v-15Z",
    "M5 19.5A1.5 1.5 0 0 0 6.5 21H19",
  ],
  login: [
    "M14 3h4.5A1.5 1.5 0 0 1 20 4.5v15a1.5 1.5 0 0 1-1.5 1.5H14",
    "M9.5 16.5 14 12 9.5 7.5",
    "M14 12H3",
  ],
  logout: [
    "M10 21H5.5A1.5 1.5 0 0 1 4 19.5v-15A1.5 1.5 0 0 1 5.5 3H10",
    "M16 16.5 20.5 12 16 7.5",
    "M20.5 12H9",
  ],
  userPlus: [
    "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z",
    "M2.5 21a6.5 6.5 0 0 1 13 0",
    "M19 8v6",
    "M16 11h6",
  ],
  send: ["M21 3 10.5 13.5", "M21 3l-6.5 18-4-7.5L3 9.5 21 3Z"],
  sparkle: [
    "M12 3.5l1.9 5 5.1 1.9-5.1 1.9L12 17.5l-1.9-5.2L5 10.4l5.1-1.9L12 3.5Z",
    "M19 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7.7-1.8Z",
  ],
  refresh: [
    "M20.5 11A8.5 8.5 0 0 0 5.3 6.7L3.5 8.5",
    "M3.5 3.5v5h5",
    "M3.5 13a8.5 8.5 0 0 0 15.2 4.3l1.8-1.8",
    "M20.5 20.5v-5h-5",
  ],
  panel: [
    "M4.5 4h15A1.5 1.5 0 0 1 21 5.5v13a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5v-13A1.5 1.5 0 0 1 4.5 4Z",
    "M15 4v16",
  ],
  menu: ["M4 6.5h16", "M4 12h16", "M4 17.5h16"],
  close: ["M6 6l12 12", "M18 6 6 18"],
  shield: ["M12 3l7.5 3v6c0 4.4-3.2 8.2-7.5 9-4.3-.8-7.5-4.6-7.5-9V6L12 3Z", "M9 12l2 2 4-4"],
  globe: [
    "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z",
    "M3 12h18",
    "M12 3c2.4 2.5 3.5 5.5 3.5 9s-1.1 6.5-3.5 9c-2.4-2.5-3.5-5.5-3.5-9S9.6 5.5 12 3Z",
  ],
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, className = "size-5" }: { name: IconName; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 ${className}`}
      aria-hidden="true"
      focusable="false"
    >
      {PATHS[name].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

/** Marque DarijaCare : bulle de dialogue sur un carré dégradé (pas de logo d'inwi). */
export function BrandMark({ className = "size-9" }: { className?: string }) {
  return (
    <span
      className={`grid shrink-0 place-items-center rounded-xl bg-linear-to-br from-lumineux via-vif to-profond text-white shadow-lg shadow-vif/30 ${className}`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" className="size-[58%]" fill="currentColor">
        <path d="M12 3.5c-5 0-8.5 3.3-8.5 7.6 0 2.2.9 4 2.5 5.4l-.8 3.8 4.3-2.2c.8.2 1.6.3 2.5.3 5 0 8.5-3.3 8.5-7.3S17 3.5 12 3.5Z" />
        <circle cx="8.6" cy="11.2" r="1.15" fill="#4b1486" />
        <circle cx="12" cy="11.2" r="1.15" fill="#4b1486" />
        <circle cx="15.4" cy="11.2" r="1.15" fill="#4b1486" />
      </svg>
    </span>
  );
}
