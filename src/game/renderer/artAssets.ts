import type { PassengerAppearance } from '../types';

/**
 * Hand-painted watercolor art (generated in Gemini, cut out in scripts/art).
 * Everything here degrades gracefully: until an image has loaded (or in tests / SSR) the
 * renderer falls back to its procedural drawing, so the game never blocks on art.
 */

const BASE = `${(import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/'}assets/art/`;

export const COMMUTER_COUNT = 8;
export const KHALASI_POSES = 4;

const cache = new Map<string, HTMLImageElement>();

export function art(name: string): HTMLImageElement | null {
  if (typeof Image === 'undefined') return null;
  let img = cache.get(name);
  if (!img) {
    img = new Image();
    img.decoding = 'async';
    img.src = `${BASE}${name}`;
    cache.set(name, img);
  }
  return img.complete && img.naturalWidth > 0 ? img : null;
}

/** Kick off loading of every sprite so the first frames are already painted. */
export function preloadArt(): void {
  art('street_bg.jpg');
  for (let i = 0; i < COMMUTER_COUNT; i++) art(`commuter_${i}.png`);
  for (let i = 0; i < KHALASI_POSES; i++) art(`khalasi_${i}.png`);
  art('microbus.png');
  art('driver.png');
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Pick a stable painted commuter for an appearance (props steer toward the matching character). */
export function commuterIndexFor(app: PassengerAppearance): number {
  switch (app.prop) {
    case 'cane':
      return 1; // elder in dhaka topi
    case 'basket':
      return hash(app.top) % 2 === 0 ? 2 : 6; // vegetable seller / porter
    case 'briefcase':
      return 3;
    case 'headphones':
      return 4;
    case 'beads':
      return 5;
    case 'backpack':
      return app.hat === 'sunhat' ? 7 : hash(app.top + app.hair) % 2 === 0 ? 0 : 7;
    default:
      break;
  }
  if (app.hat === 'sunhat') return 7;
  if (app.hat === 'topi') return 1;
  return hash(app.top + app.bottom + app.hair) % COMMUTER_COUNT;
}

export interface ArtFigureOpts {
  seated: boolean;
  raisingHand: boolean;
  wavePhase: number;
}

const STAND_H = 100; // matches the procedural figure (feet y=+8 up to head y~-92)

/** Draw a painted commuter. Origin = feet centre, faces right. Returns false if art is not ready. */
export function drawCommuterSprite(
  ctx: CanvasRenderingContext2D,
  app: PassengerAppearance,
  opts: ArtFigureOpts
): boolean {
  const img = art(`commuter_${commuterIndexFor(app)}.png`);
  if (!img) return false;
  const h = STAND_H;
  const w = (img.naturalWidth / img.naturalHeight) * h;
  ctx.save();
  if (opts.seated) {
    // Seated: hips rest on the cushion, legs hidden behind the seat front.
    ctx.beginPath();
    ctx.rect(-60, -140, 120, 140 - 6);
    ctx.clip();
    ctx.translate(0, 4);
    ctx.scale(0.92, 0.92);
  } else if (opts.raisingHand) {
    ctx.rotate(Math.sin(opts.wavePhase) * 0.04);
  }
  ctx.drawImage(img, -w / 2, 8 - h, w, h);
  ctx.restore();
  return true;
}

export type KhalasiPose = 'lean' | 'shout' | 'count' | 'change';

export function drawKhalasiSprite(
  ctx: CanvasRenderingContext2D,
  pose: KhalasiPose
): boolean {
  const idx = { lean: 0, shout: 1, count: 2, change: 3 }[pose];
  const img = art(`khalasi_${idx}.png`);
  if (!img) return false;
  const h = STAND_H + 4;
  const w = (img.naturalWidth / img.naturalHeight) * h;
  // khalasi_0 includes the door frame on the left; anchor on the figure's feet
  const anchorX = idx === 0 ? w * 0.55 : w / 2;
  ctx.drawImage(img, -anchorX, 8 - h, w, h);
  return true;
}

/** Painted male bus driver, seated at the wheel. Origin = seat base. */
export function drawDriverSprite(
  ctx: CanvasRenderingContext2D,
  steerOsc: number
): boolean {
  const img = art('driver.png');
  if (!img) return false;
  const h = 92;
  const w = (img.naturalWidth / img.naturalHeight) * h;
  ctx.save();
  ctx.rotate(steerOsc * 0.006);
  ctx.drawImage(img, -w * 0.48, 6 - h, w, h);
  ctx.restore();
  return true;
}
