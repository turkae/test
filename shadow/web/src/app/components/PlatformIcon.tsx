import type { Platform } from "../ngl/strings";

/** Platform simgeleri (sade, tek renk SVG; rengi `currentColor` belirler). */
export function PlatformIcon({ id, size = 24 }: { id: Platform; size?: number }) {
  const p = { width: size, height: size, viewBox: "0 0 24 24", "aria-hidden": true, focusable: false } as const;
  switch (id) {
    case "instagram":
      return (
        <svg {...p} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="3" width="18" height="18" rx="5.2" /><circle cx="12" cy="12" r="4.1" /><circle cx="17.3" cy="6.7" r=".7" fill="currentColor" stroke="none" />
        </svg>
      );
    case "snapchat":
      return (
        <svg {...p} fill="currentColor">
          <path d="M12 2.6c2.9 0 4.9 2.1 4.9 5v2c.3.2.8.3 1.4.4.5.1.7.7.3 1-.5.4-1.2.7-1.6.8.6 1.5 1.7 2.4 3 2.8.3.1.3.5.1.7-.6.5-1.6.7-2.3.8-.1.4-.2.8-.4 1-.3.3-1 .1-1.6.1-1.2 0-1.7 1.8-3.8 1.8s-2.6-1.8-3.8-1.8c-.6 0-1.3.2-1.6-.1-.2-.2-.3-.6-.4-1-.7-.1-1.7-.3-2.3-.8-.2-.2-.2-.6.1-.7 1.3-.4 2.4-1.3 3-2.8-.4-.1-1.1-.4-1.6-.8-.4-.3-.2-.9.3-1 .6-.1 1.1-.2 1.4-.4v-2c0-2.9 2-5 4.9-5z" />
        </svg>
      );
    case "whatsapp":
      return (
        <svg {...p} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3.4 20.6l1.3-4.6A8.6 8.6 0 1 1 8 19.3z" />
          <path d="M9 8.6c-.2.9.1 2.1 1.5 3.6s2.8 2.1 3.7 1.9c.6-.1 1-.6 1.1-1.1l-1.7-.9-.8.7c-.8-.3-1.7-1.1-2.1-2l.6-.8-.9-1.7c-.5.1-.9.2-1.4.3z" fill="currentColor" stroke="none" />
        </svg>
      );
    case "x":
      return (
        <svg {...p} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
          <path d="M4.5 4.5h3.7l11.3 15h-3.7z" strokeLinejoin="round" /><path d="M4.8 19.5l6.1-6.5M13.1 11l6-6.5" />
        </svg>
      );
  }
}
