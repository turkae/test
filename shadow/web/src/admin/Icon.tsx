import type { ReactNode } from "react";

/** Tek renkli (currentColor) çizgi ikonlar: emoji yok, her platformda aynı keskinlikte görünür. */
const P: Record<string, ReactNode> = {
  live: <><circle cx="12" cy="12" r="2.2" /><path d="M7.8 7.8a6 6 0 0 0 0 8.4M16.2 7.8a6 6 0 0 1 0 8.4M4.9 4.9a10 10 0 0 0 0 14.2M19.1 4.9a10 10 0 0 1 0 14.2" /></>,
  dashboard: <><rect x="3.5" y="3.5" width="7" height="8" rx="1.6" /><rect x="13.5" y="3.5" width="7" height="5" rx="1.6" /><rect x="13.5" y="11.5" width="7" height="9" rx="1.6" /><rect x="3.5" y="14.5" width="7" height="6" rx="1.6" /></>,
  users: <><circle cx="9" cy="8.5" r="3.2" /><path d="M2.8 19.5c.4-3.4 3-5.3 6.2-5.3s5.8 1.9 6.2 5.3" /><path d="M16 5.6a3 3 0 0 1 0 5.8M18 14.6c1.8.6 3 2.2 3.2 4.9" /></>,
  messages: <><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H11l-4.5 4v-4h0A2.5 2.5 0 0 1 4 13.5z" /><path d="M8 8.5h8M8 11.5h5" /></>,
  telemetry: <><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4.5" /><path d="M12 12l5.5-5.5" /><circle cx="12" cy="12" r="1" /></>,
  visitors: <><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" /><circle cx="12" cy="12" r="3" /></>,
  activity: <><path d="M3 12h4l2.5-7 4 14 2.5-7H21" /></>,
  stats: <><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></>,
  premium: <><path d="M6 4h12l3 5-9 11L3 9z" /><path d="M3 9h18M9.5 4 8 9l4 11 4-11-1.5-5" /></>,
  games: <><rect x="2.8" y="7" width="18.4" height="10.5" rx="5" /><path d="M7.5 10.5v3.5M5.8 12.2h3.4" /><circle cx="15.6" cy="11.2" r=".9" /><circle cx="18" cy="13.2" r=".9" /></>,
  reports: <><path d="M5 21V4M5 4h11l-2 4 2 4H5" /></>,
  security: <><path d="M12 3 4.5 6v5.5c0 4.5 3 8 7.5 9.5 4.5-1.5 7.5-5 7.5-9.5V6z" /><path d="m9 12 2.2 2.2L15.5 10" /></>,
  settings: <><circle cx="12" cy="12" r="3" /><path d="M12 2.8v2.5M12 18.7v2.5M2.8 12h2.5M18.7 12h2.5M5.5 5.5l1.8 1.8M16.7 16.7l1.8 1.8M5.5 18.5l1.8-1.8M16.7 7.3l1.8-1.8" /></>,
  audit: <><path d="M6 3h9l4 4v14H6z" /><path d="M14.5 3v5H19M9 12h7M9 15.5h7M9 8.5h2.5" /></>,
  home: <><path d="M3.5 11 12 4l8.5 7M6 9.5V20h12V9.5" /><path d="M10 20v-5h4v5" /></>,
  search: <><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></>,
  back: <><path d="M10 6 4 12l6 6M4 12h16" /></>,
  logout: <><path d="M9 4H5.5A1.5 1.5 0 0 0 4 5.5v13A1.5 1.5 0 0 0 5.5 20H9M15 8l4 4-4 4M19 12H9" /></>,
  refresh: <><path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7" /></>,
  bell: <><path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0" /></>,
  bellOff: <><path d="M6 16V11a6 6 0 0 1 9-5.2M18 11v5l1.5 2H8M10 20.5a2 2 0 0 0 4 0M4 4l16 16" /></>,
  eye: <><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" /><circle cx="12" cy="12" r="3" /></>,
  close: <><path d="M6 6l12 12M18 6 6 18" /></>,
  ban: <><circle cx="12" cy="12" r="8.5" /><path d="m6 6 12 12" /></>,
  trash: <><path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5" /></>,
  pause: <><circle cx="12" cy="12" r="8.5" /><path d="M10 8.5v7M14 8.5v7" /></>,
  send: <><path d="M21 3 10.5 13.5M21 3l-6.5 18-4-7.5L3 9.5z" /></>,
  flag: <><path d="M5 21V4M5 4h11l-2 4 2 4H5" /></>,
  bolt: <><path d="M13 2.5 5 13.5h6l-1 8 8-11h-6z" /></>,
  globe: <><circle cx="12" cy="12" r="8.5" /><path d="M3.5 12h17M12 3.5c2.6 2.4 3.8 5.2 3.8 8.5s-1.2 6.1-3.8 8.5c-2.6-2.4-3.8-5.2-3.8-8.5S9.4 5.9 12 3.5z" /></>,
  device: <><rect x="7" y="2.8" width="10" height="18.4" rx="2.4" /><path d="M11 18.2h2" /></>,
  desktop: <><rect x="3" y="4.5" width="18" height="12" rx="2" /><path d="M8.5 20h7M12 16.5V20" /></>,
  shield: <><path d="M12 3 4.5 6v5.5c0 4.5 3 8 7.5 9.5 4.5-1.5 7.5-5 7.5-9.5V6z" /></>,
  megaphone: <><path d="M4 10v4h3l8 4V6L7 10zM18.5 9.5a3.5 3.5 0 0 1 0 5" /></>,
  link: <><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" /></>,
};

export type IconName = keyof typeof P;
export function Icon({ name, size = 20, className }: { name: string; size?: number; className?: string }) {
  return (
    <svg className={`ic${className ? ` ${className}` : ""}`} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {P[name] ?? P.dashboard}
    </svg>
  );
}
