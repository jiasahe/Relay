/** Relay's icon set: simple 24px line icons drawn for this project (no icon font, no external assets). */
import type { CategoryId } from '../engine/catalog';

const P: Record<string, string> = {
  // categories
  book: 'M4 5.5A1.5 1.5 0 0 1 5.5 4H11v15H5.5A1.5 1.5 0 0 0 4 20.5zM20 5.5A1.5 1.5 0 0 0 18.5 4H13v15h5.5a1.5 1.5 0 0 1 1.5 1.5zM11 19h2',
  laptop: 'M5 6h14v9H5zM3 18h18M10 18l.5-1h3l.5 1',
  sofa: 'M5 11V8a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v3M3 13a2 2 0 0 1 4 0v2h10v-2a2 2 0 0 1 4 0v4H3zM5 17v2M19 17v2',
  shirt: 'M9 4l3 2 3-2 5 3-2 4-2-1v10H8V10l-2 1-2-4z',
  home: 'M4 11l8-6 8 6M6 10v9h12v-9M10 19v-5h4v5',
  gift: 'M4 10h16v4H4zM6 14v6h12v-6M12 10v10M12 10c-2-4-6-4-5-1.5S12 10 12 10zM12 10c2-4 6-4 5-1.5S12 10 12 10z',
  apple: 'M12 8c-2-2-6-1-6 4 0 4 3 8 6 7 3 1 6-3 6-7 0-5-4-6-6-4zM12 8c0-2 1-3 3-4',
  wrench: 'M14.5 5a4 4 0 0 0 4.5 5.5l-8 8a2 2 0 0 1-3-3l8-8A4 4 0 0 1 14.5 5z',
  flask: 'M10 3h4M10.5 3v6L5 18a1.5 1.5 0 0 0 1.3 2h11.4A1.5 1.5 0 0 0 19 18l-5.5-9V3M7.5 15h9',
  clip: 'M8 12l6-6a3 3 0 0 1 4 4l-8 8a5 5 0 0 1-7-7l7-7',
  brick: 'M3 7h18v10H3zM3 12h18M9 7v5M15 12v5',
  hand: 'M8 12V6a1.5 1.5 0 0 1 3 0v5M11 11V4.5a1.5 1.5 0 0 1 3 0V11M14 11V6a1.5 1.5 0 0 1 3 0v7a7 7 0 0 1-7 7 6 6 0 0 1-5-3l-2-4a1.5 1.5 0 0 1 2.5-1.5L8 14',
  door: 'M6 20V4h12v16M4 20h16M14 12h.01',
  // interface
  grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  list: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4',
  pin: 'M12 21s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12zM12 11.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  truck: 'M3 6h11v10H3zM14 10h4l3 3v3h-7M7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  reset: 'M4 12a8 8 0 1 0 2.3-5.6M4 4v4h4',
  layers: 'M12 4l9 5-9 5-9-5zM3 14l9 5 9-5',
  x: 'M6 6l12 12M18 6L6 18',
  check: 'M5 12.5l4.5 4.5L19 7',
  arrow: 'M5 12h14M13 6l6 6-6 6',
  users: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3 20a6 6 0 0 1 12 0M16 4.5a3.5 3.5 0 0 1 0 6.5M17.5 14a6 6 0 0 1 3.5 6',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
  spark: 'M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M6 18l2.5-2.5M15.5 8.5L18 6',
  alert: 'M12 4l9 16H3zM12 10v4M12 17h.01',
  route: 'M6 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM18 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM8 17h6a3 3 0 0 0 0-6h-4a3 3 0 0 1 0-6h6',
  heart: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v6M12 7.5h.01',
  map: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14',
  eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
};

export type IconName = keyof typeof P;

export function Icon({ name, size = 20, title, className, strokeWidth = 1.8 }: { name: string; size?: number; title?: string; className?: string; strokeWidth?: number }) {
  const d = P[name] ?? P.info!;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round"
      className={className} role={title ? 'img' : undefined} aria-hidden={title ? undefined : true} aria-label={title} focusable="false">
      <path d={d} />
    </svg>
  );
}

/** Calm, distinct tones per category: a tint for the background and an ink for the drawing. */
export const CAT_TONE: Record<CategoryId, { bg: string; ink: string }> = {
  school: { bg: '#f3ead6', ink: '#7a5a1c' },
  electronics: { bg: '#e2ebf3', ink: '#2c5578' },
  furniture: { bg: '#efe4da', ink: '#7a4b2c' },
  clothing: { bg: '#e9e3f0', ink: '#5b4680' },
  household: { bg: '#e3efe8', ink: '#2f6249' },
  kids: { bg: '#f6e3e1', ink: '#8c3f36' },
  food: { bg: '#ebf0dc', ink: '#56662a' },
  tools: { bg: '#e6e6e1', ink: '#4b4e48' },
  lab: { bg: '#def0ef', ink: '#256663' },
  office: { bg: '#ece9e1', ink: '#5c5848' },
  building: { bg: '#f1e5dc', ink: '#83503a' },
  services: { bg: '#e2eee6', ink: '#245c42' },
  facilities: { bg: '#e7e9f2', ink: '#3f4a7a' },
};

export const CAT_ICON: Record<CategoryId, string> = {
  school: 'book', electronics: 'laptop', furniture: 'sofa', clothing: 'shirt', household: 'home', kids: 'gift', food: 'apple',
  tools: 'wrench', lab: 'flask', office: 'clip', building: 'brick', services: 'hand', facilities: 'door',
};

/**
 * Category illustration used when a listing has no photo. It is an illustration, never a picture of the item,
 * and the caller labels it as such.
 */
export function CategoryArt({ category, size = 56, className }: { category: CategoryId; size?: number; className?: string }) {
  const tone = CAT_TONE[category] ?? CAT_TONE.household;
  return (
    <div className={`cat-art ${className ?? ''}`} style={{ background: tone.bg, color: tone.ink }} aria-hidden="true">
      <svg className="cat-art-pattern" viewBox="0 0 120 80" preserveAspectRatio="xMidYMid slice">
        <circle cx="96" cy="14" r="26" fill="currentColor" opacity=".07" />
        <circle cx="18" cy="74" r="30" fill="currentColor" opacity=".06" />
      </svg>
      <Icon name={CAT_ICON[category] ?? 'info'} size={size} strokeWidth={1.4} />
    </div>
  );
}

/** Raw path data, for drawing icons inside other SVGs (map markers). */
export const ICON_PATHS = P;
