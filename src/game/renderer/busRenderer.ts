import {
  AISLE_MAX_X,
  AISLE_MIN_X,
  DOORWAY_ZONE,
} from '../bus/BusInterior';
import {
  BUS_TIERS,
  DOOR_POS,
  DRIVER_POS,
  KATHMANDU_STOPS,
  KHALASI_POS,
  getActiveSlots,
} from '../data/routes';
import { getPaintDef } from '../systems/garageSystem';
import { getNearestReachablePassenger } from '../systems/simulation';
import { formatNepali } from '../utils/nepaliText';
import type {
  BusSlot,
  CurbCommuter,
  GameState,
  Passenger,
  PassengerAppearance,
  SeatZoneType,
  StreetActivity,
  TimeOfDay,
  TrafficVehicle,
} from '../types';
import {
  BUS_FOOTPRINT,
  LANE_GEOMETRY,
  WORLD_Y,
  getCommuterRenderLayer,
} from '../world/WorldGeometry';
import { drawKathmanduCorridorStreetscape } from './kathmanduScenery';
import {
  art,
  drawCommuterSprite,
  drawDriverSprite,
  drawKhalasiSprite,
  preloadArt,
  type KhalasiPose,
} from './artAssets';

export const LOGICAL_W = 960;
export const LOGICAL_H = 540;
const DOOR_ZOOM = 1.3;
const DOOR_CAM_Y = 318;

export interface CanvasHit {
  kind: 'bus' | 'passenger' | 'curb' | 'door' | 'driver' | 'aisle';
  id?: string;
  wx?: number;
}

const INK = '#382423';

const PALETTES: Record<
  TimeOfDay,
  {
    skyTop: string;
    skyMid: string;
    skyBot: string;
    sunColor: string;
    hillFar: string;
    hillMid: string;
    bldgA: string;
    bldgB: string;
    bldgC: string;
    winLit: string;
    road: string;
    sidewalk: string;
    windowTint: string;
    beamTint: string;
  }
> = {
  early_morning: {
    skyTop: '#6b7e99',
    skyMid: '#c49b94',
    skyBot: '#f5d6b5',
    sunColor: '#ffe9ba',
    hillFar: '#6d7887',
    hillMid: '#52616a',
    bldgA: '#a67464',
    bldgB: '#c9a68a',
    bldgC: '#755c5c',
    winLit: '#ffefc4',
    road: '#4d484d',
    sidewalk: '#988b82',
    windowTint: 'rgba(246, 224, 198, 0.30)',
    beamTint: 'rgba(255, 228, 178, 0.11)',
  },
  morning: {
    skyTop: '#d49d80',
    skyMid: '#ebc59e',
    skyBot: '#f9e6c4',
    sunColor: '#fff2cc',
    hillFar: '#838c8b',
    hillMid: '#64726e',
    bldgA: '#b8765c',
    bldgB: '#d6ae88',
    bldgC: '#8b6359',
    winLit: '#fff2cf',
    road: '#584e4c',
    sidewalk: '#a69382',
    windowTint: 'rgba(250, 232, 198, 0.34)',
    beamTint: 'rgba(255, 235, 185, 0.12)',
  },
  morning_rush: {
    skyTop: '#8fb4c9',
    skyMid: '#d4d6c5',
    skyBot: '#f7e6c4',
    sunColor: '#fff4d1',
    hillFar: '#7b8c8b',
    hillMid: '#5f736e',
    bldgA: '#ba7a5e',
    bldgB: '#d9b28c',
    bldgC: '#8a645a',
    winLit: '#fff5d6',
    road: '#58504e',
    sidewalk: '#a89684',
    windowTint: 'rgba(246, 236, 210, 0.30)',
    beamTint: 'rgba(255, 238, 192, 0.12)',
  },
  midday: {
    skyTop: '#6ea3c7',
    skyMid: '#adc9d6',
    skyBot: '#e8e4d1',
    sunColor: '#fff9e6',
    hillFar: '#6d8585',
    hillMid: '#546e68',
    bldgA: '#bc7b5c',
    bldgB: '#d8b08a',
    bldgC: '#8a6558',
    winLit: '#eef4f5',
    road: '#565252',
    sidewalk: '#a69888',
    windowTint: 'rgba(222, 238, 242, 0.24)',
    beamTint: 'rgba(255, 248, 224, 0.08)',
  },
  afternoon: {
    skyTop: '#96b0b5',
    skyMid: '#cdd0be',
    skyBot: '#f0dcbb',
    sunColor: '#fff4d4',
    hillFar: '#72857f',
    hillMid: '#586b64',
    bldgA: '#b47256',
    bldgB: '#cfa580',
    bldgC: '#825f55',
    winLit: '#f6e7cb',
    road: '#524c4b',
    sidewalk: '#9c8c7e',
    windowTint: 'rgba(232, 238, 235, 0.28)',
    beamTint: 'rgba(255, 240, 200, 0.09)',
  },
  evening: {
    skyTop: '#9c4e46',
    skyMid: '#d47f57',
    skyBot: '#f5c284',
    sunColor: '#ffe0a3',
    hillFar: '#704d57',
    hillMid: '#543943',
    bldgA: '#9e5342',
    bldgB: '#c47e58',
    bldgC: '#6e4140',
    winLit: '#ffdf94',
    road: '#43353b',
    sidewalk: '#856761',
    windowTint: 'rgba(246, 182, 122, 0.36)',
    beamTint: 'rgba(255, 206, 128, 0.16)',
  },
  sunset: {
    skyTop: '#b05a48',
    skyMid: '#dc8a5d',
    skyBot: '#f7ca8c',
    sunColor: '#ffe7b3',
    hillFar: '#78535c',
    hillMid: '#593d46',
    bldgA: '#a35644',
    bldgB: '#ca835a',
    bldgC: '#754442',
    winLit: '#ffe29e',
    road: '#46373c',
    sidewalk: '#8a6c64',
    windowTint: 'rgba(248, 188, 128, 0.36)',
    beamTint: 'rgba(255, 212, 134, 0.15)',
  },
  night: {
    skyTop: '#161b30',
    skyMid: '#242a45',
    skyBot: '#353754',
    sunColor: '#f2e6ca',
    hillFar: '#1d2238',
    hillMid: '#26293f',
    bldgA: '#312a3d',
    bldgB: '#403447',
    bldgC: '#292436',
    winLit: '#ffd075',
    road: '#211e29',
    sidewalk: '#3c3642',
    windowTint: 'rgba(38, 44, 72, 0.42)',
    beamTint: 'rgba(255, 214, 135, 0.08)',
  },
};

const ZONE_FABRIC: Record<
  SeatZoneType,
  { back: string; backShade: string; cushion: string; tagBg: string; tagText: string }
> = {
  buda: {
    back: '#c8924f',
    backShade: '#a47034',
    cushion: '#855829',
    tagBg: 'rgba(248, 224, 166, 0.88)',
    tagText: '#3b2514',
  },
  mahila: {
    back: '#b5606c',
    backShade: '#8f4450',
    cushion: '#73353f',
    tagBg: 'rgba(247, 206, 212, 0.88)',
    tagText: '#3d1920',
  },
  apanga: {
    back: '#4f8594',
    backShade: '#396775',
    cushion: '#2c515c',
    tagBg: 'rgba(202, 236, 245, 0.88)',
    tagText: '#173038',
  },
  general: {
    back: '#557a7d',
    backShade: '#3f5f62',
    cushion: '#314c4f',
    tagBg: 'transparent',
    tagText: 'transparent',
  },
  standing: {
    back: '#557a7d',
    backShade: '#3f5f62',
    cushion: '#314c4f',
    tagBg: 'transparent',
    tagText: 'transparent',
  },
};

function posMod(n: number, m: number): number {
  return ((n % m) + m) % m;
}

function addRoundRectSubpath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  addRoundRectSubpath(ctx, x, y, w, h, r);
}

export class MicrobusRenderer {
  private t = 0;
  private doorFocus = 0;
  private doorCamX = 640;
  private hover: CanvasHit | null = null;
  private skyGradCache: Partial<Record<TimeOfDay, CanvasGradient>> = {};

  constructor() {
    preloadArt();
  }

  /** Painted Kathmandu street, looped with a slow parallax. Returns false until the art has loaded. */
  private drawPaintedStreet(
    ctx: CanvasRenderingContext2D,
    state: GameState
  ): boolean {
    const img = art('street_bg.jpg');
    if (!img) return false;
    const h = WORLD_Y.farCurb;
    const w = (img.naturalWidth / img.naturalHeight) * h;
    const shift = posMod(state.worldScroll * 0.42, w);
    for (let x = -shift - 4; x < LOGICAL_W + 160; x += w - 1) {
      ctx.drawImage(img, Math.floor(x), 0, Math.ceil(w), h);
    }
    // Time-of-day wash so dusk and night still read on the painted backdrop
    const tint: Partial<Record<TimeOfDay, string>> = {
      early_morning: 'rgba(120, 140, 190, 0.22)',
      morning_rush: 'rgba(255, 224, 170, 0.08)',
      evening: 'rgba(240, 130, 80, 0.2)',
      sunset: 'rgba(235, 110, 70, 0.26)',
      night: 'rgba(14, 22, 58, 0.55)',
    };
    const wash = tint[state.timeOfDay];
    if (wash) {
      ctx.fillStyle = wash;
      ctx.fillRect(0, 0, LOGICAL_W, h);
    }
    return true;
  }

  public setHover(h: CanvasHit | null): void {
    this.hover = h;
  }

  /**
   * Permanent fixed side-view cutaway framing for 960x540 logical resolution.
   * Keeps the entire microbus interior (~80% stage width), open entrance,
   * roadside curb, stop signpost, and Kathmandu streetscape simultaneously visible.
   */
  private getCameraTransform(): {
    scale: number;
    offsetX: number;
    offsetY: number;
  } {
    const f = this.doorFocus;
    const scale = 0.985 + (DOOR_ZOOM - 0.985) * f;
    const cx = 499.5 + (this.doorCamX - 499.5) * f;
    const cy = 260 + (DOOR_CAM_Y - 260) * f;
    return {
      scale,
      offsetX: LOGICAL_W / 2 - cx * scale,
      offsetY: LOGICAL_H / 2 - cy * scale,
    };
  }

  /**
   * Door-hanger camera: whenever the khalasi is working the doorway (at a stop,
   * approaching one, or standing near the door) the camera eases in so the curb
   * crowd and footboard fill the screen. Walking back into the aisle eases out
   * to the full cutaway so every seat is still visible.
   */
  private updateCamera(state: GameState, dt: number): void {
    const wantsDoor =
      state.phase === 'PLAYING' &&
      state.career.role !== 'driver' &&
      (state.atStop || state.segmentProgress > 0.8 || state.khalasiX > 520);
    const target = wantsDoor && !state.settings.reducedMotion ? 1 : 0;
    const k = Math.min(1, dt * 2.6);
    this.doorFocus += (target - this.doorFocus) * k;
    if (Math.abs(target - this.doorFocus) < 0.002) this.doorFocus = target;
    const camTarget = Math.max(470, Math.min(715, state.khalasiX + 140));
    this.doorCamX += (camTarget - this.doorCamX) * Math.min(1, dt * 3);
  }

  public screenToWorld(
    _state: GameState,
    lx: number,
    ly: number
  ): { wx: number; wy: number } {
    const { scale, offsetX, offsetY } = this.getCameraTransform();
    return {
      wx: (lx - offsetX) / scale,
      wy: (ly - offsetY) / scale,
    };
  }

  public worldToLogical(
    _state: GameState,
    wx: number,
    wy: number
  ): { lx: number; ly: number } {
    const { scale, offsetX, offsetY } = this.getCameraTransform();
    return {
      lx: wx * scale + offsetX,
      ly: wy * scale + offsetY,
    };
  }

  public hitTest(state: GameState, lx: number, ly: number): CanvasHit | null {
    const { wx, wy } = this.screenToWorld(state, lx, ly);

    // 1. Onboard passengers (front-to-back inside the cabin)
    const sorted = [...state.passengers]
      .filter((p) => p.state !== 'exiting')
      .sort((a, b) => b.y - a.y);

    for (const p of sorted) {
      if (wx >= p.x - 26 && wx <= p.x + 26 && wy >= p.y - 92 && wy <= p.y + 16) {
        return { kind: 'passenger', id: p.id };
      }
    }

    // 2. Roadside commuters at the waiting area, boarding apron, or far sidewalk
    for (const c of state.curbCommuters) {
      if (c.intent === 'exited') continue;
      const cy =
        typeof c.y === 'number'
          ? c.y
          : c.intent !== 'walking_by' && c.intent !== 'refused' && c.x >= 645
            ? WORLD_Y.waitingArea
            : WORLD_Y.farSidewalkWalk;
      if (wx >= c.x - 26 && wx <= c.x + 26 && wy >= cy - 88 && wy <= cy + 16) {
        return { kind: 'curb', id: c.id };
      }
    }

    // 3. Sliding door / entrance -> signal driver (Thap-Thap!)
    if (
      wx >= DOORWAY_ZONE.minX + 12 &&
      wx <= DOORWAY_ZONE.maxX + 4 &&
      wy >= 152 &&
      wy <= 406
    ) {
      return { kind: 'door' };
    }

    // 4. Driver cabin (Maila Dai)
    if (
      wx >= DRIVER_POS.x - 36 &&
      wx <= DRIVER_POS.x + 42 &&
      wy >= DRIVER_POS.y - 90 &&
      wy <= DRIVER_POS.y + 40
    ) {
      return { kind: 'driver' };
    }

    // 5. Walkable central aisle floor -> click to walk the Khalasi there
    if (wx >= AISLE_MIN_X - 18 && wx <= AISLE_MAX_X + 6 && wy >= 292 && wy <= 406) {
      return { kind: 'aisle', wx: Math.max(AISLE_MIN_X, Math.min(AISLE_MAX_X, wx)) };
    }
    return null;
  }

  public render(ctx: CanvasRenderingContext2D, state: GameState, dt: number): void {
    this.t += dt;
    this.updateCamera(state, dt);
    const pal = PALETTES[state.timeOfDay] ?? PALETTES.morning;
    ctx.imageSmoothingEnabled = true;

    // 1. Sky & Sunlight / Overcast Tint
    let sky = this.skyGradCache[state.timeOfDay];
    if (!sky) {
      sky = ctx.createLinearGradient(0, 0, 0, 390);
      sky.addColorStop(0, pal.skyTop);
      sky.addColorStop(0.55, pal.skyMid);
      sky.addColorStop(1, pal.skyBot);
      this.skyGradCache[state.timeOfDay] = sky;
    }
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

    if (state.weather === 'cloudy' || state.weather === 'rain') {
      ctx.fillStyle =
        state.weather === 'rain'
          ? 'rgba(38, 48, 62, 0.24)'
          : 'rgba(130, 142, 152, 0.16)';
      ctx.fillRect(0, 0, LOGICAL_W, 400);
    }

    const cam = this.getCameraTransform();
    const shakeSq = state.shakeTrauma * state.shakeTrauma;
    const sx = state.settings.reducedMotion ? 0 : Math.sin(this.t * 54) * 7 * shakeSq;
    const sy = state.settings.reducedMotion ? 0 : Math.cos(this.t * 60) * 5 * shakeSq;

    ctx.save();
    ctx.translate(cam.offsetX + sx, cam.offsetY + sy);
    ctx.scale(cam.scale, cam.scale);

    // 2. Distant Kathmandu Valley Hills, Location-Specific Streetscape & Waiting Shelter
    this.drawKathmanduBackdrop(ctx, state, pal);

    // 3. Authoritative Road Surface, Sidewalk, Curb & Lane Markings (WorldGeometry)
    this.drawRoad(ctx, state, pal);

    // 4. Far-Sidewalk Street Activity (vendors, parked taxis, dogs, far-side crossers)
    this.drawStreetActivities(ctx, state, 'far');

    // 5. Far-Sidewalk Pedestrians & Approaching Commuters (y < 418)
    this.drawCurbCommuters(ctx, state, 'far');

    // 6. Far-Lane Opposite Traffic & Bus-Lane Traffic (strictly behind/non-overlapping with player bus)
    this.drawTrafficVehicles(ctx, state, 'behind_and_bus');

    // 7. Microbus Cutaway Shell, Interior, Seats, Passengers, Driver & Khalasi
    this.drawMicrobus(ctx, state, pal);

    // 8. Boarding-Apron & Departing Commuters (y >= 418, right at the open entrance & waiting bay)
    this.drawCurbCommuters(ctx, state, 'near');

    // 9. Crossing Pedestrians who have visibly stepped onto the near side of the road
    this.drawStreetActivities(ctx, state, 'near');

    // 10. Foreground Outer-Lane Traffic (y=516, low-profile scooters/motorcycles/taxis/cars strictly below bus wheels!)
    this.drawTrafficVehicles(ctx, state, 'foreground');

    // 11. Quiet Floating Earnings Notices
    this.drawNotices(ctx, state);

    ctx.restore();

    if (state.weather === 'rain') {
      this.drawRain(ctx);
    }
  }

  private drawKathmanduBackdrop(
    ctx: CanvasRenderingContext2D,
    state: GameState,
    pal: (typeof PALETTES)[TimeOfDay]
  ): void {
    if (this.drawPaintedStreet(ctx, state)) return;

    // Soft glowing sun disc & warm horizon bloom
    ctx.fillStyle = 'rgba(255, 232, 184, 0.22)';
    ctx.beginPath();
    ctx.arc(768, 112, 82, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = pal.sunColor;
    ctx.beginPath();
    ctx.arc(768, 112, 34, 0, Math.PI * 2);
    ctx.fill();

    // Soft drifting clouds
    const cloudTile = 700;
    const cloudShift = posMod(state.worldScroll * 0.03 + this.t * 4, cloudTile);
    ctx.fillStyle = 'rgba(255, 236, 206, 0.28)';
    for (let cx = -cloudShift - 160; cx < LOGICAL_W + 240; cx += cloudTile) {
      roundRectPath(ctx, cx + 60, 74, 150, 22, 11);
      ctx.fill();
      roundRectPath(ctx, cx + 95, 62, 85, 20, 10);
      ctx.fill();
      roundRectPath(ctx, cx + 380, 96, 130, 18, 9);
      ctx.fill();
    }

    // Distant Valley Hills + Swayambhu Stupa
    const hillTile = 620;
    const hillShift = posMod(state.worldScroll * 0.08, hillTile);
    ctx.fillStyle = pal.hillFar;
    for (let x = -hillShift - 160; x < LOGICAL_W + 240; x += hillTile) {
      ctx.beginPath();
      ctx.moveTo(x, 390);
      ctx.quadraticCurveTo(x + 130, 192, x + 280, 238);
      ctx.quadraticCurveTo(x + 410, 148, x + 530, 226);
      ctx.quadraticCurveTo(x + 580, 245, x + hillTile, 214);
      ctx.lineTo(x + hillTile, 390);
      ctx.closePath();
      ctx.fill();

      // Swayambhu white dome & golden spire on hill peak
      ctx.fillStyle = '#f2e6d0';
      ctx.beginPath();
      ctx.arc(x + 410, 182, 10, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#e6b854';
      ctx.fillRect(x + 408, 165, 4, 11);
      ctx.fillStyle = pal.hillFar;
    }

    // Mid hills
    const midTile = 540;
    const midShift = posMod(state.worldScroll * 0.16, midTile);
    ctx.fillStyle = pal.hillMid;
    for (let x = -midShift - 160; x < LOGICAL_W + 240; x += midTile) {
      ctx.beginPath();
      ctx.moveTo(x, 395);
      ctx.quadraticCurveTo(x + 160, 252, x + 320, 286);
      ctx.quadraticCurveTo(x + 430, 244, x + midTile, 280);
      ctx.lineTo(x + midTile, 395);
      ctx.closePath();
      ctx.fill();
    }

    // Subtle night stars
    if (state.timeOfDay === 'night') {
      ctx.fillStyle = 'rgba(255, 246, 224, 0.55)';
      for (let i = 0; i < 18; i++) {
        const stx = (i * 97 + 40) % LOGICAL_W;
        const sty = 18 + ((i * 43) % 92);
        ctx.fillRect(stx, sty, 2, 2);
      }
    }

    // Location-authentic continuously scrolling Kathmandu streetscape (5 stops + bus-stop waiting shelter)
    const isLowLight =
      state.timeOfDay === 'evening' ||
      state.timeOfDay === 'sunset' ||
      state.timeOfDay === 'night' ||
      state.timeOfDay === 'early_morning';
    drawKathmanduCorridorStreetscape(
      ctx,
      state,
      {
        bldgA: pal.bldgA,
        bldgB: pal.bldgB,
        bldgC: pal.bldgC,
        winLit: pal.winLit,
        isLowLight,
      },
      LOGICAL_W
    );
  }

  private drawRoad(
    ctx: CanvasRenderingContext2D,
    state: GameState,
    pal: (typeof PALETTES)[TimeOfDay]
  ): void {
    // Far sidewalk (WORLD_Y.farSidewalkTop=364 .. farCurb=392)
    ctx.fillStyle = pal.sidewalk;
    ctx.fillRect(
      -160,
      WORLD_Y.farSidewalkTop,
      LOGICAL_W + 320,
      WORLD_Y.farCurb - WORLD_Y.farSidewalkTop
    );
    // Far curb stone edge (392 .. 396)
    ctx.fillStyle = 'rgba(42, 28, 28, 0.34)';
    ctx.fillRect(
      -160,
      WORLD_Y.farCurb,
      LOGICAL_W + 320,
      WORLD_Y.roadTop - WORLD_Y.farCurb
    );

    // Asphalt road surface (396 .. 540)
    ctx.fillStyle = pal.road;
    ctx.fillRect(-160, WORLD_Y.roadTop, LOGICAL_W + 320, 220);

    // Wet monsoon road reflection sheen
    if (state.weather === 'rain') {
      ctx.fillStyle = 'rgba(130, 165, 194, 0.16)';
      ctx.fillRect(-160, WORLD_Y.roadTop, LOGICAL_W + 320, 160);
    }

    // Subtle yellow/cream center divider between opposite (416) and bus lane (454)
    const dashTile = 115;
    const dashShift = posMod(state.worldScroll * 1.45, dashTile);
    ctx.fillStyle = 'rgba(240, 212, 152, 0.56)';
    for (let x = -dashShift - dashTile; x < LOGICAL_W + 220; x += dashTile) {
      ctx.fillRect(x, WORLD_Y.roadCenterLine, 52, 4);
    }

    // Dashed lane divider between bus lane (454) and foreground outer passing lane (516)
    ctx.fillStyle = 'rgba(235, 224, 200, 0.42)';
    for (let x = -dashShift - dashTile; x < LOGICAL_W + 220; x += dashTile) {
      ctx.fillRect(x + 28, 482, 44, 4);
    }

    // Authentic Kathmandu painted yellow-and-black bus-stop curb along the waiting shelter apron
    if ((state.atStop || state.segmentProgress >= 0.86) && !state.isMidRouteStop) {
      ctx.save();
      for (let i = 0; i < 10; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(242, 198, 94, 0.82)' : 'rgba(42, 34, 34, 0.78)';
        ctx.fillRect(790 + i * 16, WORLD_Y.farCurb - 2, 16, 5);
      }
      ctx.restore();
    }

    // Grounded soft tire & chassis shadow directly beneath the player microbus (y=442..460)
    ctx.fillStyle = 'rgba(20, 12, 13, 0.44)';
    roundRectPath(ctx, BUS_FOOTPRINT.rearX + 6, WORLD_Y.laneSameBus - 10, 772, 18, 9);
    ctx.fill();
  }

  /**
   * Layered Kathmandu traffic renderer driven directly by WorldGeometry lane depths:
   * - 'behind_and_bus': draws opposite-lane vehicles (y=416, behind bus) and same_bus vehicles (y=454, clear of bus footprint).
   * - 'foreground': draws low-profile outer passing-lane vehicles (y=516, strictly below bus wheels & cabin!).
   */
  private drawTrafficVehicles(
    ctx: CanvasRenderingContext2D,
    state: GameState,
    layer: 'behind_and_bus' | 'foreground'
  ): void {
    const vehicles = state.traffic?.vehicles ?? [];
    if (vehicles.length === 0) return;

    const laneOrder: TrafficVehicle['lane'][] =
      layer === 'behind_and_bus' ? ['opposite', 'same_bus'] : ['same_outer'];

    for (const lane of laneOrder) {
      const geom = LANE_GEOMETRY[lane];
      for (const v of vehicles) {
        if (v.lane !== lane) continue;
        if (v.x < -170 || v.x > LOGICAL_W + 170) continue;
        this.drawTrafficVehicle(ctx, state, v, geom.baselineY, geom.scale);
      }
    }
  }

  private drawTrafficVehicle(
    ctx: CanvasRenderingContext2D,
    state: GameState,
    v: TrafficVehicle,
    yBase: number,
    laneScale: number
  ): void {
    const reduced = state.settings.reducedMotion;
    const isMoving = v.speed > 0.05;
    const vibAmp = reduced ? 0 : isMoving ? 1.15 : 0.45;
    const vibY = Math.sin(v.vibrationPhase) * vibAmp;
    const pitch = reduced
      ? 0
      : v.braking && isMoving
        ? 0.025
        : v.state === 'overtaking'
          ? -0.018
          : 0;

    ctx.save();
    ctx.translate(v.x, yBase);

    // Grounded soft tire shadow on asphalt
    ctx.fillStyle = 'rgba(22, 13, 14, 0.34)';
    ctx.beginPath();
    ctx.ellipse(0, 2, v.length * 0.48 * laneScale, 5.2 * laneScale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Flip horizontally for opposite-direction travel & apply lane perspective scale
    ctx.scale(v.direction * laneScale, laneScale);

    const drawSpinWheel = (cx: number, cy: number, r: number) => {
      ctx.fillStyle = '#231b1d';
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = '#7c706b';
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.48, 0, Math.PI * 2);
      ctx.fill();
      // Rotating spoke dot for crisp rolling motion
      const a = v.wheelPhase;
      ctx.fillStyle = '#d6c7b4';
      ctx.beginPath();
      ctx.arc(
        cx + Math.cos(a) * (r * 0.32),
        cy + Math.sin(a) * (r * 0.32),
        Math.max(1.2, r * 0.16),
        0,
        Math.PI * 2
      );
      ctx.fill();
    };

    const drawHeadlight = (hx: number, hy: number) => {
      if (!v.headlightsOn) return;
      ctx.save();
      const beam = ctx.createLinearGradient(hx, hy, hx + 46, hy + 8);
      beam.addColorStop(0, 'rgba(255, 238, 178, 0.34)');
      beam.addColorStop(1, 'rgba(255, 238, 178, 0)');
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(hx, hy - 3);
      ctx.lineTo(hx + 46, hy - 11);
      ctx.lineTo(hx + 46, hy + 12);
      ctx.lineTo(hx, hy + 4);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fff5cc';
      ctx.beginPath();
      ctx.arc(hx, hy, 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    const drawBrakeLight = (bx: number, by: number) => {
      ctx.save();
      if (v.braking) {
        ctx.fillStyle = 'rgba(235, 68, 54, 0.34)';
        ctx.beginPath();
        ctx.arc(bx - 2, by, 7.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ff594a';
      } else {
        ctx.fillStyle = '#8f312c';
      }
      roundRectPath(ctx, bx - 2.5, by - 2.5, 4.5, 5, 1.5);
      ctx.fill();
      ctx.restore();
    };

    // Suspension-animated vehicle chassis
    ctx.save();
    ctx.translate(0, vibY);
    ctx.rotate(pitch);

    if (v.type === 'taxi') {
      // Classic Kathmandu white/black-roof Maruti taxi
      const bodyColors = ['#efe3cd', '#ebe0cb', '#e5d9c3', '#f2e8d5'];
      ctx.fillStyle = bodyColors[v.variant % bodyColors.length];
      roundRectPath(ctx, -38, -26, 76, 19, 6);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // Black cabin roof + windows
      ctx.fillStyle = '#2d2629';
      roundRectPath(ctx, -23, -41, 44, 16, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#9db5b8';
      roundRectPath(ctx, -17, -37, 15, 10, 2);
      ctx.fill();
      roundRectPath(ctx, 2, -37, 15, 10, 2);
      ctx.fill();

      // Yellow Kathmandu taxi sign on roof
      ctx.fillStyle = '#e5b143';
      roundRectPath(ctx, -7, -46, 14, 5, 1.5);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.1;
      ctx.stroke();

      drawHeadlight(37, -17);
      drawBrakeLight(-37, -17);
    } else if (v.type === 'car') {
      // Ordinary Kathmandu private hatchback / sedan
      const carColors = ['#697e8c', '#8f594d', '#5c7566', '#b89b72'];
      ctx.fillStyle = carColors[v.variant % carColors.length];
      roundRectPath(ctx, -40, -26, 80, 19, 6);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.8;
      ctx.stroke();
      roundRectPath(ctx, -24, -41, 46, 17, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#a8bec2';
      roundRectPath(ctx, -18, -37, 16, 10, 2);
      ctx.fill();
      roundRectPath(ctx, 2, -37, 16, 10, 2);
      ctx.fill();

      drawHeadlight(39, -17);
      drawBrakeLight(-39, -17);
    } else if (v.type === 'microbus') {
      // Other Kathmandu public microbus passing along the road
      const bodies = ['#e8d4b3', '#e0e6d8', '#ead8be', '#dde4e2'];
      const stripes = ['#3b6b6e', '#b5563c', '#4a6b52', '#4d5d7a'];
      ctx.fillStyle = bodies[v.variant % bodies.length];
      roundRectPath(ctx, -53, -53, 106, 46, 8);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.stroke();
      // Roof rack
      ctx.fillStyle = '#473634';
      ctx.fillRect(-38, -57, 66, 3.5);
      // Side stripe
      ctx.fillStyle = stripes[v.variant % stripes.length];
      ctx.fillRect(-52, -22, 104, 7);
      // Windows
      ctx.fillStyle = '#8fa9ad';
      for (let wx = -44; wx <= 28; wx += 24) {
        roundRectPath(ctx, wx, -46, 19, 17, 3);
        ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
      drawHeadlight(52, -16);
      drawBrakeLight(-52, -18);
    } else if (v.type === 'delivery') {
      // Kathmandu Tata Ace / mini delivery truck
      const cabColors = ['#d4a44e', '#4c7573', '#b85a45', '#d9ccb2'];
      const tarpColors = ['#7c634b', '#5d7362', '#8a5948', '#6b6761'];
      // Cargo box
      ctx.fillStyle = tarpColors[v.variant % tarpColors.length];
      roundRectPath(ctx, -47, -50, 62, 38, 4);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.8;
      ctx.stroke();
      // Tarp vertical ribs
      ctx.strokeStyle = 'rgba(56, 36, 35, 0.35)';
      ctx.lineWidth = 1.2;
      for (const rx of [-32, -16, 0]) {
        ctx.beginPath();
        ctx.moveTo(rx, -49);
        ctx.lineTo(rx, -13);
        ctx.stroke();
      }
      // Front cab
      ctx.fillStyle = cabColors[v.variant % cabColors.length];
      roundRectPath(ctx, 16, -42, 30, 32, 5);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.fillStyle = '#9db5b8';
      roundRectPath(ctx, 26, -38, 16, 13, 2);
      ctx.fill();
      // Chassis rail
      ctx.fillStyle = '#382b2c';
      ctx.fillRect(-46, -13, 90, 6);

      drawHeadlight(45, -16);
      drawBrakeLight(-46, -15);
    } else if (v.type === 'motorcycle') {
      // Kathmandu commuter motorcycle (sportier frame + leaning rider posture)
      const tankColors = ['#b5463a', '#355c6e', '#3c3638', '#c48335'];
      const jacketColors = ['#3b4a57', '#613c3a', '#485947', '#4a4354'];
      const riderLean = v.state === 'overtaking' ? 0.16 : v.braking ? -0.05 : 0.08;

      // Frame & fuel tank
      ctx.strokeStyle = '#302527';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(-15, -8);
      ctx.lineTo(0, -21);
      ctx.lineTo(14, -27);
      ctx.lineTo(17, -8);
      ctx.stroke();
      ctx.fillStyle = tankColors[v.variant % tankColors.length];
      roundRectPath(ctx, -4, -26, 17, 9, 4);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.4;
      ctx.stroke();
      // Seat & exhaust
      ctx.fillStyle = '#2d2324';
      roundRectPath(ctx, -18, -22, 16, 6, 3);
      ctx.fill();
      ctx.fillStyle = '#8c837d';
      ctx.fillRect(-20, -11, 14, 3);

      // Rider with helmet & forward posture
      ctx.save();
      ctx.translate(-5, -21);
      ctx.rotate(riderLean);
      ctx.fillStyle = jacketColors[v.variant % jacketColors.length];
      roundRectPath(ctx, -7, -20, 14, 21, 5);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      // Arm gripping handlebar
      ctx.strokeStyle = jacketColors[v.variant % jacketColors.length];
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(4, -14);
      ctx.lineTo(16, -6);
      ctx.stroke();
      // Helmet + visor
      ctx.fillStyle = v.variant % 2 === 0 ? '#2b2427' : '#d9ccb2';
      ctx.beginPath();
      ctx.arc(1, -26, 7.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#475f6b';
      ctx.fillRect(4, -28, 4.5, 4);
      ctx.restore();

      drawHeadlight(18, -24);
      drawBrakeLight(-20, -19);
    } else {
      // Classic Kathmandu commuter scooter (step-through body + upright rider)
      const bodyColors = ['#8f473c', '#3c6e71', '#d6b46c', '#5e705c'];
      const jacketColors = ['#475761', '#7d4a52', '#526356', '#6b594b'];
      ctx.fillStyle = bodyColors[v.variant % bodyColors.length];
      roundRectPath(ctx, -19, -22, 34, 13, 5);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      // Front leg shield & handlebar stem
      roundRectPath(ctx, 8, -32, 8, 22, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#2d2426';
      ctx.fillRect(10, -35, 5, 4);

      // Upright commuter rider
      ctx.fillStyle = jacketColors[v.variant % jacketColors.length];
      roundRectPath(ctx, -9, -41, 14, 21, 5);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.strokeStyle = jacketColors[v.variant % jacketColors.length];
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(2, -34);
      ctx.lineTo(11, -32);
      ctx.stroke();
      // Helmet
      ctx.fillStyle = v.variant % 2 === 0 ? '#362c2e' : '#e6d7bd';
      ctx.beginPath();
      ctx.arc(-2, -47, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      drawHeadlight(17, -27);
      drawBrakeLight(-20, -17);
    }

    ctx.restore(); // end chassis vibration/pitch

    // Grounded rotating wheels (stay planted on asphalt!)
    if (v.type === 'taxi' || v.type === 'car') {
      drawSpinWheel(-23, -6, 7.2);
      drawSpinWheel(23, -6, 7.2);
    } else if (v.type === 'microbus') {
      drawSpinWheel(-32, -7, 8.5);
      drawSpinWheel(32, -7, 8.5);
    } else if (v.type === 'delivery') {
      drawSpinWheel(-28, -7, 8);
      drawSpinWheel(28, -7, 8);
    } else if (v.type === 'motorcycle') {
      drawSpinWheel(-15, -7, 7.2);
      drawSpinWheel(17, -7, 7.2);
    } else {
      drawSpinWheel(-12, -6, 6.2);
      drawSpinWheel(13, -6, 6.2);
    }

    ctx.restore();
  }

  /**
   * Subtle everyday Kathmandu roadside activity (vendor at produce stall,
   * shopper with woven bags, roadside crosser, resting/walking street dog, parked taxi).
   * Drawn along the far sidewalk behind the microbus so it adds warmth without chaos.
   */
  private drawStreetActivities(
    ctx: CanvasRenderingContext2D,
    state: GameState,
    layer: 'far' | 'near'
  ): void {
    const activities = state.traffic?.streetActivities ?? [];
    for (const act of activities) {
      if (act.x < -120 || act.x > LOGICAL_W + 120) continue;
      const actY =
        act.kind === 'roadside_crosser' && typeof act.y === 'number'
          ? act.y
          : WORLD_Y.farSidewalkWalk;
      const isNear = act.kind === 'roadside_crosser' && actY >= 418;
      if (layer === 'far' ? isNear : !isNear) continue;
      this.drawSingleStreetActivity(ctx, state, act);
    }
  }

  private drawSingleStreetActivity(
    ctx: CanvasRenderingContext2D,
    state: GameState,
    act: StreetActivity
  ): void {
    const reduced = state.settings.reducedMotion;

    if (act.kind === 'vendor_stall') {
      // Small Kathmandu roadside produce stall + vendor standing beside it
      const vx = act.x;
      const vy = 374;
      const bob = reduced ? 0 : Math.sin(act.phase) * 1.2;
      ctx.save();
      ctx.translate(vx, vy);
      // Vendor standing gently behind wooden produce table
      ctx.save();
      ctx.translate(-12, -6 + bob);
      ctx.scale(0.84, 0.84);
      this.drawAnimeFigure(
        ctx,
        {
          skin: '#d99e78',
          skinShadow: '#b37a56',
          hair: '#2a1f21',
          hairStyle: act.variant % 2 === 0 ? 'bun' : 'short',
          top: act.variant % 2 === 0 ? '#b5564c' : '#4f7368',
          topShadow: act.variant % 2 === 0 ? '#853830' : '#355249',
          bottom: '#3f363d',
          accent: '#e3b354',
          hat: act.variant % 2 === 0 ? 'none' : 'topi',
          prop: 'none',
        },
        {
          mood: 'happy',
          seated: false,
          raisingHand: false,
          holdingNote: false,
          wavePhase: act.phase,
        }
      );
      ctx.restore();

      // Compact wooden stall & fresh vegetable baskets in front of vendor
      ctx.fillStyle = '#6ea152';
      ctx.beginPath();
      ctx.arc(-20, -14, 10, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#e08941';
      ctx.beginPath();
      ctx.arc(-2, -14, 10, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#c45047';
      ctx.beginPath();
      ctx.arc(16, -14, 9, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#7d5336';
      roundRectPath(ctx, -32, -15, 62, 16, 3);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
    } else if (act.kind === 'shopper_walk' || act.kind === 'roadside_crosser') {
      const sy =
        act.kind === 'roadside_crosser' && typeof act.y === 'number'
          ? act.y
          : WORLD_Y.farSidewalkWalk;
      const depthScale =
        act.kind === 'roadside_crosser'
          ? 0.84 + Math.max(0, Math.min(1, (sy - WORLD_Y.farSidewalkWalk) / 120)) * 0.16
          : 0.86;
      const bob =
        !reduced &&
        (act.walkSpeed > 0 ||
          act.crossingState === 'crossing_far' ||
          act.crossingState === 'crossing_near')
          ? Math.abs(Math.sin(act.phase * 2.6)) * 3.0
          : 0;
      const tops = ['#5c7b82', '#b0694f', '#7a5a78', '#5c7858'];
      const topShades = ['#40585e', '#824833', '#573d55', '#3e543b'];
      const top = tops[act.variant % tops.length];
      const topShadow = topShades[act.variant % topShades.length];

      ctx.save();
      ctx.fillStyle = 'rgba(24, 14, 15, 0.26)';
      ctx.beginPath();
      ctx.ellipse(act.x, sy + 5 * depthScale, 12 * depthScale, 4 * depthScale, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.translate(act.x, sy - bob);
      ctx.scale(depthScale * act.walkDir, depthScale);
      this.drawAnimeFigure(
        ctx,
        {
          skin: '#ddb08c',
          skinShadow: '#b88b68',
          hair: '#291e20',
          hairStyle: act.variant % 2 === 0 ? 'short' : 'long',
          top,
          topShadow,
          bottom: '#3a3f4a',
          accent: '#e0b052',
          hat: act.variant === 2 ? 'topi' : 'none',
          prop: 'none',
        },
        {
          mood: 'calm',
          seated: false,
          raisingHand: false,
          holdingNote: false,
          wavePhase: act.phase,
        }
      );

      // Woven Kathmandu shopping bags swinging gently in hand
      if (act.kind === 'shopper_walk') {
        const swing = reduced ? 0 : Math.sin(act.phase * 2.6) * 2.5;
        ctx.fillStyle = '#cf6348';
        roundRectPath(ctx, 11 + swing, -22, 11, 14, 2.5);
        ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.fillStyle = '#4e8073';
        roundRectPath(ctx, -20 - swing, -20, 10, 13, 2.5);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    } else if (act.kind === 'street_dog') {
      // Cozy Kathmandu street dog either curled resting or gently trotting along the sidewalk
      const dy = 388;
      const trot = !act.resting && !reduced ? Math.abs(Math.sin(act.phase * 3.2)) * 2.4 : 0;
      const tailWag = reduced ? 0 : Math.sin(act.phase * 4) * 3;
      ctx.save();
      ctx.translate(act.x, dy - trot);
      ctx.scale(act.resting ? 1 : act.walkDir, 1);

      if (act.resting) {
        ctx.fillStyle = '#c4864b';
        ctx.beginPath();
        ctx.ellipse(0, -6, 13, 7, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(10, -10, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#7a4b25';
        ctx.fillRect(7, -14, 3, 5);
        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.arc(12.5, -10.5, 1.1, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Walking dog with tiny legs & wagging tail
        ctx.strokeStyle = '#8f592b';
        ctx.lineWidth = 2.6;
        const legOff = reduced ? 0 : Math.sin(act.phase * 5) * 3;
        ctx.beginPath();
        ctx.moveTo(-7, -7);
        ctx.lineTo(-7 - legOff, 0);
        ctx.moveTo(6, -7);
        ctx.lineTo(6 + legOff, 0);
        ctx.moveTo(-12, -11);
        ctx.lineTo(-17, -15 + tailWag * 0.5);
        ctx.stroke();

        ctx.fillStyle = act.variant % 2 === 0 ? '#c4864b' : '#b57b4a';
        ctx.beginPath();
        ctx.ellipse(0, -11, 12, 6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(11, -15, 5.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#7a4b25';
        ctx.fillRect(8, -19, 3, 5);
        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.arc(13, -15.5, 1.1, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    } else if (act.kind === 'parked_taxi') {
      // Stationary Maruti taxi parked neatly by the far roadside curb
      ctx.save();
      ctx.translate(act.x, 386);
      ctx.fillStyle = 'rgba(22, 13, 14, 0.28)';
      ctx.beginPath();
      ctx.ellipse(0, 1, 38, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e8dcc8';
      roundRectPath(ctx, -36, -24, 72, 18, 5);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = '#2d2629';
      roundRectPath(ctx, -22, -38, 42, 15, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#9db5b8';
      ctx.fillRect(-16, -34, 14, 9);
      ctx.fillRect(2, -34, 14, 9);
      ctx.fillStyle = '#d9a441';
      ctx.fillRect(-6, -42, 12, 4);
      ctx.fillStyle = '#241c1e';
      ctx.beginPath();
      ctx.arc(-21, -4, 6.5, 0, Math.PI * 2);
      ctx.arc(21, -4, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawMicrobus(
    ctx: CanvasRenderingContext2D,
    state: GameState,
    pal: (typeof PALETTES)[TimeOfDay]
  ): void {
    const tier = BUS_TIERS[state.busTierIndex];
    const customPaint =
      state.customization?.paintId && state.customization.paintId !== 'kalanki_cream'
        ? getPaintDef(state.customization.paintId)
        : null;
    const bodyColor = customPaint ? customPaint.bodyColor : tier.bodyColor;
    const stripeColor = customPaint ? customPaint.stripeColor : tier.stripeColor;
    const trimColor = customPaint ? customPaint.trimColor : tier.trimColor;
    const slots = getActiveSlots(state.busTierIndex, state.upgrades?.capacity ?? 0);
    const exteriorLv = state.upgrades?.exterior ?? 0;
    const interiorLv = state.upgrades?.interior ?? 0;
    const cleanliness = state.condition?.cleanliness ?? 100;

    const windowSpecs = [
      { x: 112, w: 162 },
      { x: 288, w: 168 },
      { x: 470, w: 164 },
      { x: 648, w: 86 }, // sliding door glass
      { x: 748, w: 94 }, // front driver windshield
    ];

    // Wheels planted squarely on WORLD_Y.laneSameBus (420 + 34 = 454!)
    const wheelRot = state.worldScroll * 0.045;
    const drawWheel = (cx: number, cy: number) => {
      const r = BUS_FOOTPRINT.wheelRadius;
      ctx.fillStyle = '#241c1e';
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#3b2e2f';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = state.upgrades?.tyres >= 2 ? '#807671' : '#695f5b';
      ctx.beginPath();
      ctx.arc(cx, cy, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#b8a99a';
      for (let i = 0; i < 4; i++) {
        const a = wheelRot + (i * Math.PI) / 2;
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * 9.5, cy + Math.sin(a) * 9.5, 2.7, 0, Math.PI * 2);
        ctx.fill();
      }
    };
    drawWheel(BUS_FOOTPRINT.rearWheelX, BUS_FOOTPRINT.wheelCenterY);
    drawWheel(BUS_FOOTPRINT.frontWheelX, BUS_FOOTPRINT.wheelCenterY);

    // Subtle grounded cabin suspension heave & acceleration/braking pitch around wheelbase midpoint
    ctx.save();
    if (!state.settings.reducedMotion) {
      ctx.translate(486, 405 + state.suspensionBounce);
      ctx.rotate(state.suspensionPitch);
      ctx.translate(-486, -405);
    }

    // Roof rack & tied travel luggage
    ctx.fillStyle = exteriorLv >= 2 ? '#594238' : '#473634';
    roundRectPath(ctx, 138, 110, 560, 7, 3);
    ctx.fill();
    for (const px of [168, 360, 558, 678]) {
      ctx.fillRect(px, 117, 5, 16);
    }
    roundRectPath(ctx, 190, 86, 86, 24, 5);
    ctx.fillStyle = '#4c7073';
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.stroke();
    roundRectPath(ctx, 290, 90, 64, 20, 5);
    ctx.fillStyle = '#b5724a';
    ctx.fill();
    ctx.stroke();

    // Exterior Upgrade visual embellishments: LED roof fog bar & Nepali triangular pennants!
    if (exteriorLv >= 1) {
      roundRectPath(ctx, 738, 120, 42, 11, 3);
      ctx.fillStyle = '#33282a';
      ctx.fill();
      ctx.fillStyle = '#ffe58f';
      ctx.fillRect(744, 123, 30, 5);
    }
    if (exteriorLv >= 2) {
      // Traditional Nepali red & saffron triangular roof pennants fluttering gently
      const flutter = state.settings.reducedMotion ? 0 : Math.sin(this.t * 8) * 3;
      ctx.fillStyle = '#c43e38';
      ctx.beginPath();
      ctx.moveTo(816, 132);
      ctx.lineTo(816, 110);
      ctx.lineTo(836, 116 + flutter * 0.4);
      ctx.lineTo(816, 124);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#f2b84b';
      ctx.fillRect(814, 110, 2.5, 22);
    }

    // Outer microbus shell with TRUE transparent window cutouts (evenodd)
    ctx.beginPath();
    addRoundRectSubpath(ctx, 82, 132, 780, 280, 22);
    for (const w of windowSpecs) {
      addRoundRectSubpath(ctx, w.x, 166, w.w, 128, 14);
    }
    if (state.doorOpen > 0.08) {
      addRoundRectSubpath(ctx, 648, 292, 86, 106, 6);
    }
    ctx.fillStyle = bodyColor;
    ctx.fill('evenodd');

    // Subtle top sunlit rim highlight on bus roof
    ctx.fillStyle = 'rgba(255, 246, 222, 0.35)';
    roundRectPath(ctx, 94, 136, 756, 12, 6);
    ctx.fill();

    // Custom Bus Nameplate neatly painted on the upper fascia strip
    if (state.customization?.busName) {
      ctx.fillStyle = '#2d1e1d';
      ctx.font = '700 10px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(state.customization.busName, 420, 148, 340);
      ctx.textAlign = 'left';
    }

    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.5;
    roundRectPath(ctx, 82, 132, 780, 280, 22);
    ctx.stroke();

    // Warm cream interior cabin wall frame (also punched with window cutouts!)
    ctx.beginPath();
    addRoundRectSubpath(ctx, 96, 152, 748, 244, 12);
    for (const w of windowSpecs) {
      addRoundRectSubpath(ctx, w.x, 166, w.w, 128, 14);
    }
    if (state.doorOpen > 0.08) {
      addRoundRectSubpath(ctx, 648, 292, 86, 106, 6);
    }
    ctx.fillStyle = interiorLv >= 2 ? '#ebd2ad' : '#dfbe94';
    ctx.fill('evenodd');

    // Soft lower interior wood/teal paneling (leaves doorway open when door slides!)
    ctx.fillStyle = interiorLv >= 1 ? '#3b6469' : '#466a6c';
    ctx.fillRect(96, 304, 552, 92);
    ctx.fillRect(734, 304, 110, 92);
    if (state.doorOpen <= 0.08) {
      ctx.fillRect(648, 304, 86, 92);
    } else {
      ctx.fillStyle = '#334d4f';
      ctx.fillRect(648, 384, 86, 12);
    }
    ctx.fillStyle = '#335052';
    ctx.fillRect(96, 378, 552, 18);
    ctx.fillRect(734, 378, 110, 18);

    // 5 Rounded Panoramic Bus Windows (subtle translucent glass + sunset sunbeams + horizontal bar!)
    for (const w of windowSpecs) {
      roundRectPath(ctx, w.x, 166, w.w, 128, 14);
      ctx.save();
      ctx.globalAlpha = 0.45;
      ctx.fillStyle = pal.windowTint;
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.clip();
      ctx.fillStyle = pal.beamTint;
      ctx.beginPath();
      ctx.moveTo(w.x + 12, 164);
      ctx.lineTo(w.x + 76, 164);
      ctx.lineTo(w.x + 36, 298);
      ctx.lineTo(w.x - 18, 298);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = '#5e453e';
      ctx.fillRect(w.x + 2, 226, w.w - 4, 6);

      roundRectPath(ctx, w.x, 166, w.w, 128, 14);
      ctx.strokeStyle = '#4a3532';
      ctx.lineWidth = 4;
      ctx.stroke();
    }

    // Animated windshield wiper blade sweeping across the front windshield during rain!
    if (state.weather === 'rain') {
      const wiperAngle = -0.35 + Math.sin(state.wiperPhase ?? this.t * 4.5) * 0.52;
      ctx.save();
      ctx.translate(826, 290);
      ctx.rotate(wiperAngle);
      ctx.strokeStyle = '#241c1d';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-42, -96);
      ctx.stroke();
      ctx.restore();
    }

    // Overhead Kathmandu microbus sticker ads above grab rail
    const cabinAds = [
      { x: 382, bg: '#d95b3b', fg: '#fff6e4', text: 'HIMAL NOODLES' },
      { x: 468, bg: '#2f6f7e', fg: '#fff6e4', text: 'EVEREST 4G' },
      { x: 554, bg: '#d69c36', fg: '#231618', text: 'GORKHA TEA' },
    ];
    ctx.save();
    ctx.font = 'bold 7.5px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const ad of cabinAds) {
      roundRectPath(ctx, ad.x, 144, 78, 13, 3);
      ctx.fillStyle = ad.bg;
      ctx.fill();
      ctx.strokeStyle = '#3c2924';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = ad.fg;
      ctx.fillText(ad.text, ad.x + 39, 150.5);
    }
    ctx.restore();

    // Overhead grab rail (warm polished brass when Interior upgraded!) & swaying straps
    ctx.fillStyle = interiorLv >= 1 ? '#d9aa52' : '#a89c92';
    ctx.fillRect(116, 160, 520, 4);
    const accelSway = state.settings.reducedMotion
      ? 0
      : -state.busAcceleration * 8.5;
    const sway = state.settings.reducedMotion
      ? 0
      : Math.sin(this.t * 3.5) * (1.4 + state.busSpeed * 3.2) + accelSway;
    for (let sx = 158; sx <= 610; sx += 75) {
      ctx.strokeStyle = '#4a3634';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sx, 164);
      ctx.lineTo(sx + sway, 190);
      ctx.stroke();
      roundRectPath(ctx, sx + sway - 4.5, 190, 9, 8, 2);
      ctx.fillStyle = interiorLv >= 2 ? '#e0a63b' : '#cf6c4a';
      ctx.fill();
    }

    // Marigold garland near front windshield
    const marigolds = ['#eb862f', '#f5bd3d', '#d45a31'];
    for (let i = 0; i < 9; i++) {
      ctx.fillStyle = marigolds[i % marigolds.length];
      ctx.beginPath();
      ctx.arc(744 + i * 11, 158 + Math.sin((i / 8) * Math.PI) * 16, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Clip interior actors cleanly inside the microbus cabin frame
    ctx.save();
    roundRectPath(ctx, 94, 148, 756, 256, 12);
    ctx.clip();

    // Subtle doorway threshold sill glow when Khalasi is standing at the entrance
    if (
      state.phase === 'PLAYING' &&
      state.khalasiX >= DOORWAY_ZONE.proximityMinX
    ) {
      const doorPulse =
        state.spatialFeedback?.kind === 'reached_doorway'
          ? 0.45 + 0.35 * (state.spatialFeedback.timer / state.spatialFeedback.maxTimer)
          : 0.24;
      ctx.save();
      ctx.fillStyle = `rgba(246, 210, 122, ${doorPulse.toFixed(3)})`;
      roundRectPath(ctx, DOORWAY_ZONE.minX + 2, 381, 80, 11, 4);
      ctx.fill();
      ctx.restore();
    }

    // Single valid in-reach passenger (prompt appears ONLY when within reach & unobstructed)
    const showPrompt =
      state.phase === 'PLAYING' &&
      !state.paused &&
      !state.selectedPassengerId &&
      !(state.khalasiMoving && state.khalasiTargetX !== null);
    const nearestReachable = showPrompt ? getNearestReachablePassenger(state) : null;

    // Back-row seats & back-row passengers
    const backSeats = slots.filter((s) => s.row === 'back');
    const frontSeats = slots.filter((s) => s.row === 'front' && s.zone !== 'standing');
    for (const s of backSeats) {
      this.drawSeat(ctx, s);
    }
    const backSlotIds = new Set(backSeats.map((s) => s.id));
    for (const p of state.passengers) {
      if (p.state !== 'boarding' && p.slotId && backSlotIds.has(p.slotId)) {
        this.drawPassenger(ctx, state, p, nearestReachable?.id === p.id);
      }
    }

    // Front-row seats & front-row / standing / aisle-walking passengers
    for (const s of frontSeats) {
      this.drawSeat(ctx, s);
    }
    for (const p of state.passengers) {
      const steppingOutDoor =
        p.state === 'exiting' &&
        Math.abs(p.x - DOORWAY_ZONE.thresholdX) <= 14 &&
        p.y > DOORWAY_ZONE.interiorY + 4;
      const inBackSeatLayer =
        p.state !== 'boarding' && p.slotId !== null && backSlotIds.has(p.slotId);
      if (!inBackSeatLayer && !steppingOutDoor) {
        this.drawPassenger(ctx, state, p, nearestReachable?.id === p.id);
      }
    }

    // Soulful warm-brown cabin dog peeking by the aisle
    this.drawCabinDog(ctx, 628, 372);

    // Driver & Dashboard
    this.drawDriver(ctx, state);

    // Diegetic floor-level spatial feedback (reached passenger, doorway, blocked, too far)
    this.drawSpatialFeedback(ctx, state);

    // Walkable Khalasi in the central aisle
    this.drawKhalasi(ctx, state);

    // Tactile in-world currency handoff & helping visual feedback
    this.drawInteractionEffects(ctx, state);

    // Soft floating golden dust motes inside the sunlit cabin
    ctx.save();
    ctx.globalAlpha = 0.36;
    ctx.fillStyle = '#fff3cf';
    for (let i = 0; i < 12; i++) {
      const mx = 130 + ((i * 57 + this.t * (6 + (i % 3) * 3)) % 560);
      const my = 180 + Math.sin(this.t * 1.2 + i) * 35 + (i % 4) * 30;
      ctx.beginPath();
      ctx.arc(mx, my, 1.8 + (i % 2), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    ctx.restore(); // end cabin clip

    // Exiting passengers actively stepping DOWN out through the open doorway threshold
    for (const p of state.passengers) {
      if (
        p.state === 'exiting' &&
        Math.abs(p.x - DOORWAY_ZONE.thresholdX) <= 14 &&
        p.y > DOORWAY_ZONE.interiorY + 4
      ) {
        this.drawPassenger(ctx, state, p, false);
      }
    }

    // Bottom cutaway frame trim (paint-aware cream, teal, terracotta stripes)
    ctx.fillStyle = bodyColor;
    ctx.fillRect(84, 394, 562, 18);
    ctx.fillStyle = stripeColor;
    ctx.fillRect(84, 400, 562, 6);
    ctx.fillStyle = trimColor;
    ctx.fillRect(84, 407, 562, 5);

    // Subtle Kathmandu road dust / monsoon mud wear on lower panel when bus needs a wash
    if (cleanliness < 68) {
      const dirtAlpha = Math.min(0.45, ((68 - cleanliness) / 68) * 0.45);
      ctx.fillStyle = `rgba(92, 66, 46, ${dirtAlpha.toFixed(3)})`;
      ctx.fillRect(84, 398, 562, 14);
      ctx.fillRect(738, 392, 120, 20);
    }

    // Front nose & bumper
    ctx.fillStyle = bodyColor;
    roundRectPath(ctx, 738, 296, 122, 116, 14);
    ctx.fill();
    ctx.fillStyle = stripeColor;
    ctx.fillRect(738, 344, 122, 20);
    roundRectPath(ctx, 848, 354, 14, 22, 4);
    ctx.fillStyle = exteriorLv >= 3 ? '#ffffff' : '#fff2c2';
    ctx.fill();

    // Warm Headlight Beam in low-light (early_morning, evening, sunset, night) or rain
    const headlightsActive =
      state.timeOfDay === 'night' ||
      state.timeOfDay === 'evening' ||
      state.timeOfDay === 'sunset' ||
      state.timeOfDay === 'early_morning' ||
      state.weather === 'rain';
    if (headlightsActive) {
      ctx.save();
      const beamLen = exteriorLv >= 2 ? 170 : 128;
      const beamGrad = ctx.createLinearGradient(860, 365, 860 + beamLen, 390);
      beamGrad.addColorStop(
        0,
        state.timeOfDay === 'night'
          ? 'rgba(255, 240, 178, 0.42)'
          : 'rgba(255, 236, 174, 0.24)'
      );
      beamGrad.addColorStop(1, 'rgba(255, 236, 174, 0)');
      ctx.fillStyle = beamGrad;
      ctx.beginPath();
      ctx.moveTo(860, 354);
      ctx.lineTo(860 + beamLen, 326);
      ctx.lineTo(860 + beamLen, 428);
      ctx.lineTo(860, 376);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Sliding Door (translucent cutaway panel — softens gracefully when slid open so Khalasi & doorway stay clear!)
    const slidePx = state.doorOpen * 74;
    const dx = 648 - slidePx;
    const doorStrokeAlpha = 0.24 + (1 - state.doorOpen) * 0.76;
    ctx.save();
    ctx.globalAlpha = 0.14 + (1 - state.doorOpen) * 0.12;
    ctx.fillStyle = bodyColor;
    ctx.fillRect(dx, 296, 86, 112);
    ctx.fillStyle = stripeColor;
    ctx.fillRect(dx, 344, 86, 20);
    ctx.restore();

    ctx.save();
    ctx.globalAlpha = doorStrokeAlpha;
    roundRectPath(ctx, dx + 2, 166, 82, 242, 8);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.stroke();
    roundRectPath(ctx, dx + 66, 314, 13, 6, 2);
    ctx.fillStyle = INK;
    ctx.fill();
    ctx.restore();

    // Subtle hover cue on sliding door (click to Thap-Thap!)
    if (this.hover?.kind === 'door') {
      roundRectPath(ctx, dx, 164, 86, 246, 10);
      ctx.strokeStyle = 'rgba(255, 224, 140, 0.88)';
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    ctx.restore(); // end cabin suspension group
  }

  private drawSeat(ctx: CanvasRenderingContext2D, slot: BusSlot): void {
    const f = ZONE_FABRIC[slot.zone];
    const x = slot.x - 22;
    const y = slot.y - 48;

    // Seat backrest with soft cel-shading
    roundRectPath(ctx, x, y, 44, 48, 9);
    ctx.fillStyle = f.back;
    ctx.fill();
    ctx.fillStyle = f.backShade;
    roundRectPath(ctx, x, y + 6, 11, 38, 5);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    roundRectPath(ctx, x, y, 44, 48, 9);
    ctx.stroke();

    // Cushion
    roundRectPath(ctx, x - 2, y + 41, 48, 12, 5);
    ctx.fillStyle = f.cushion;
    ctx.fill();
    ctx.stroke();

    // Subtle vintage reserved-seat cloth stencil
    if (slot.zone !== 'general' && slot.zone !== 'standing') {
      const tagY = slot.row === 'back' ? 152 : y + 42;
      roundRectPath(ctx, slot.x - 21, tagY, 42, 12, 3);
      ctx.fillStyle = f.tagBg;
      ctx.fill();
      ctx.fillStyle = f.tagText;
      ctx.font = '700 8.5px Plus Jakarta Sans, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(slot.label, slot.x, tagY + 9);
      ctx.textAlign = 'left';
    }
  }

  private drawPassenger(
    ctx: CanvasRenderingContext2D,
    state: GameState,
    p: Passenger,
    isNearestReachable = false
  ): void {
    const hovered = this.hover?.kind === 'passenger' && this.hover.id === p.id;
    const selected = state.selectedPassengerId === p.id;
    const targetQueued = state.pendingInteractPassengerId === p.id;
    const bob =
      p.state === 'boarding' || p.state === 'exiting'
        ? Math.abs(Math.sin(this.t * 11 + p.x * 0.05)) * 4
        : Math.sin(this.t * 2.4 + p.x * 0.08) * 1.1;

    ctx.save();
    ctx.translate(p.x, p.y - bob);

    // Subtle soft selection, queued target, hover, or in-reach halo (zero floating label clutter!)
    if (selected || hovered || targetQueued) {
      ctx.fillStyle = selected
        ? 'rgba(255, 232, 166, 0.34)'
        : targetQueued
          ? 'rgba(246, 207, 112, 0.24)'
          : 'rgba(255, 244, 210, 0.2)';
      ctx.beginPath();
      ctx.ellipse(0, -40, 27, 46, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle =
        selected || targetQueued ? '#f6cf70' : 'rgba(255, 236, 184, 0.75)';
      ctx.lineWidth = selected ? 2.5 : 1.8;
      ctx.stroke();
    } else if (isNearestReachable) {
      ctx.strokeStyle = 'rgba(255, 230, 155, 0.62)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(0, -40, 26, 45, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    this.drawAnimeFigure(ctx, p.appearance, {
      mood: p.mood,
      seated: p.state === 'seated',
      raisingHand: p.wantsExit || p.lifecycle === 'EXIT_REQUESTED',
      holdingNote: p.fareReady && !p.farePaid,
      tenderedNote: p.tenderedNote,
      confused: !p.knowsDestination,
      wavePhase: this.t * 6 + p.x * 0.1,
    });

    // Crisp laminated Student ID badge when a student is flashing their card for 45% discount
    if (p.fareReady && !p.farePaid && p.studentCard && !p.studentCard.inspected) {
      ctx.save();
      const bob = Math.sin(this.t * 5 + p.x) * 2;
      roundRectPath(ctx, -16, -94 + bob, 32, 16, 4);
      ctx.fillStyle = '#e6f0fa';
      ctx.fill();
      ctx.strokeStyle = '#2d4f73';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = '#1f4369';
      ctx.font = '900 9px Plus Jakarta Sans, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('ID 45%', 0, -83 + bob);
      ctx.textAlign = 'left';
      ctx.restore();
    }

    // Restrained single [E] micro-keycap ONLY when this passenger is the active in-reach target
    if (isNearestReachable && !selected) {
      ctx.save();
      roundRectPath(ctx, -10, 6, 20, 15, 4);
      ctx.fillStyle = 'rgba(253, 245, 230, 0.92)';
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = INK;
      ctx.font = '800 9.5px Plus Jakarta Sans, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('E', 0, 17);
      ctx.textAlign = 'left';
      ctx.restore();
    }

    ctx.restore();
  }

  /**
   * Warm hand-illustrated anime/storybook character renderer (inspired by IMG_0222):
   * Sculpted chin, neck + cast shadow, sloped cel-shaded shoulders, layered hair bangs,
   * expressive eyes with catchlights, detailed Nepali props & sunset rim lighting!
   */
  private drawAnimeFigure(
    ctx: CanvasRenderingContext2D,
    app: PassengerAppearance,
    opts: {
      mood: 'happy' | 'calm' | 'confused' | 'annoyed';
      seated: boolean;
      raisingHand: boolean;
      holdingNote: boolean;
      tenderedNote?: number;
      confused?: boolean;
      wavePhase: number;
    }
  ): void {
    // Painted watercolor commuter (falls back to the procedural figure until art has loaded)
    if (
      drawCommuterSprite(ctx, app, {
        seated: opts.seated,
        raisingHand: opts.raisingHand,
        wavePhase: opts.wavePhase,
      })
    ) {
      return;
    }

    // 1. Back hair layer (for long hair behind shoulders!)
    if (app.hairStyle === 'long') {
      ctx.fillStyle = app.hair;
      ctx.beginPath();
      ctx.moveTo(-14, -64);
      ctx.quadraticCurveTo(-18, -36, -15, -18);
      ctx.lineTo(15, -18);
      ctx.quadraticCurveTo(18, -36, 14, -64);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.8;
      ctx.stroke();
    } else if (app.hairStyle === 'bun') {
      ctx.fillStyle = app.hair;
      ctx.beginPath();
      ctx.arc(-11, -70, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }

    // 2. Legs / trousers
    ctx.fillStyle = app.bottom;
    if (opts.seated) {
      roundRectPath(ctx, -12, -14, 10, 18, 4);
      ctx.fill();
      roundRectPath(ctx, 2, -14, 10, 18, 4);
      ctx.fill();
    } else {
      roundRectPath(ctx, -11, -18, 9, 26, 4);
      ctx.fill();
      roundRectPath(ctx, 2, -18, 9, 26, 4);
      ctx.fill();
    }

    // 3. Tapered Torso & Natural Curved Shoulders (cel-shaded!)
    ctx.beginPath();
    ctx.moveTo(-15, -12);
    ctx.lineTo(-17, -38);
    ctx.quadraticCurveTo(-17, -49, -6, -50);
    ctx.lineTo(6, -50);
    ctx.quadraticCurveTo(17, -49, 17, -38);
    ctx.lineTo(15, -12);
    ctx.closePath();
    ctx.fillStyle = app.top;
    ctx.fill();

    // Soft cel-shadow on left side away from sunset window
    ctx.save();
    ctx.clip();
    ctx.fillStyle = app.topShadow;
    ctx.fillRect(-19, -52, 11, 44);
    // Warm golden rim-light along right shoulder
    ctx.fillStyle = 'rgba(255, 234, 182, 0.28)';
    ctx.fillRect(11, -50, 7, 38);
    ctx.restore();

    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-15, -12);
    ctx.lineTo(-17, -38);
    ctx.quadraticCurveTo(-17, -49, -6, -50);
    ctx.lineTo(6, -50);
    ctx.quadraticCurveTo(17, -49, 17, -38);
    ctx.lineTo(15, -12);
    ctx.closePath();
    ctx.stroke();

    // Collar / inner shirt detail
    ctx.fillStyle = 'rgba(247, 238, 224, 0.85)';
    ctx.beginPath();
    ctx.moveTo(-5, -50);
    ctx.lineTo(0, -43);
    ctx.lineTo(5, -50);
    ctx.closePath();
    ctx.fill();

    // 4. Props worn over torso
    if (app.prop === 'beads') {
      // Iconic wooden monk prayer beads (IMG_0222!)
      ctx.fillStyle = app.accent;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.2;
      for (let i = -3; i <= 3; i++) {
        ctx.beginPath();
        ctx.arc(i * 4.5, -42 + Math.cos(i * 0.45) * 6, 3.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    } else if (app.prop === 'headphones') {
      // Iconic red neck headphones + tan crossbody sling bag (IMG_0222!)
      ctx.strokeStyle = '#d4bd96';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(-12, -47);
      ctx.lineTo(11, -22);
      ctx.stroke();
      roundRectPath(ctx, -4, -36, 15, 9, 4);
      ctx.fillStyle = '#c4ab82';
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.4;
      ctx.stroke();
      // Red headphone earcups around neck
      ctx.fillStyle = app.accent;
      roundRectPath(ctx, -11, -48, 6, 9, 3);
      ctx.fill();
      ctx.stroke();
      roundRectPath(ctx, 5, -48, 6, 9, 3);
      ctx.fill();
      ctx.stroke();
    } else if (app.prop === 'basket') {
      // Woven basket + crisp leafy greens (IMG_0222!)
      ctx.fillStyle = '#6da150';
      ctx.beginPath();
      ctx.ellipse(14, -36, 6, 11, -0.25, 0, Math.PI * 2);
      ctx.ellipse(20, -35, 5, 10, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.4;
      ctx.stroke();
      roundRectPath(ctx, 8, -32, 18, 17, 4);
      ctx.fillStyle = '#a87849';
      ctx.fill();
      ctx.stroke();
    } else if (app.prop === 'child') {
      // Cute toddler peeking warmly beside mother
      roundRectPath(ctx, 7, -34, 13, 16, 5);
      ctx.fillStyle = app.accent;
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = app.skin;
      ctx.beginPath();
      ctx.arc(14, -41, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = app.hair;
      ctx.beginPath();
      ctx.arc(14, -43, 7.5, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(12, -41, 1.3, 0, Math.PI * 2);
      ctx.arc(16, -41, 1.3, 0, Math.PI * 2);
      ctx.fill();
    } else if (app.prop === 'guitar') {
      ctx.strokeStyle = '#6b412a';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-14, -20);
      ctx.lineTo(18, -54);
      ctx.stroke();
      ctx.fillStyle = '#ba7440';
      ctx.beginPath();
      ctx.arc(-10, -23, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = '#3d2418';
      ctx.beginPath();
      ctx.arc(-10, -23, 3, 0, Math.PI * 2);
      ctx.fill();
    } else if (app.prop === 'cane') {
      ctx.strokeStyle = '#69442c';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(16, -28);
      ctx.lineTo(16, 6);
      ctx.stroke();
    } else if (app.prop === 'briefcase') {
      roundRectPath(ctx, -12, -22, 24, 15, 3);
      ctx.fillStyle = '#523a2e';
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    } else if (app.prop === 'backpack') {
      ctx.strokeStyle = '#382a2c';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-10, -48);
      ctx.lineTo(-10, -22);
      ctx.moveTo(10, -48);
      ctx.lineTo(10, -22);
      ctx.stroke();
    }

    // 5. Raised hand ("Roknus!") OR Waving Nepali Rupee Note (Fare Ready!)
    if (opts.raisingHand) {
      const wave = Math.sin(opts.wavePhase) * 4;
      ctx.strokeStyle = app.top;
      ctx.lineWidth = 6.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(13, -40);
      ctx.lineTo(22, -62 + wave);
      ctx.stroke();
      ctx.fillStyle = app.skin;
      ctx.beginPath();
      ctx.arc(22, -65 + wave, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    } else if (opts.holdingNote) {
      const bob = Math.sin(opts.wavePhase * 0.85) * 3.4;
      const denom = opts.tenderedNote ?? 50;
      const noteFill =
        denom >= 500
          ? '#e8c4be'
          : denom >= 100
            ? '#cde3cc'
            : denom >= 50
              ? '#cde0eb'
              : denom >= 20
                ? '#f4d9b5'
                : '#ebd8bf';
      const noteAccent =
        denom >= 500
          ? '#8c332d'
          : denom >= 100
            ? '#336b3d'
            : denom >= 50
              ? '#2e5d75'
              : '#9c5a2c';
      // Extended arm & hand offering crisp Nepali rupee note toward aisle
      ctx.strokeStyle = app.top;
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(11, -38);
      ctx.lineTo(18, -36 + bob * 0.7);
      ctx.stroke();
      ctx.fillStyle = app.skin;
      ctx.beginPath();
      ctx.arc(18, -36 + bob, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.save();
      ctx.translate(19, -42 + bob);
      ctx.rotate(-0.18 + Math.sin(opts.wavePhase * 0.6) * 0.08);
      roundRectPath(ctx, 0, -6, 20, 11.5, 2);
      ctx.fillStyle = noteFill;
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = noteAccent;
      ctx.fillRect(6, -3.2, 7.5, 5.2);
      ctx.restore();
    } else if (opts.confused) {
      // Subtle curious hand-to-chin gesture when unsure of route stop
      ctx.fillStyle = app.skin;
      ctx.beginPath();
      ctx.arc(8, -50 + Math.sin(opts.wavePhase * 0.45) * 1.4, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.3;
      ctx.stroke();
    }

    // 6. Neck + cast chin shadow
    ctx.fillStyle = app.skinShadow;
    ctx.fillRect(-4, -54, 8, 7);

    // 7. Sculpted Anime Head & Chin (NOT a plain circle!)
    ctx.beginPath();
    ctx.moveTo(-12, -64);
    ctx.quadraticCurveTo(-12, -52, 0, -50);
    ctx.quadraticCurveTo(12, -52, 12, -64);
    ctx.quadraticCurveTo(12, -77, 0, -77);
    ctx.quadraticCurveTo(-12, -77, -12, -64);
    ctx.closePath();
    ctx.fillStyle = app.skin;
    ctx.fill();
    // Subtle left cheek shading
    ctx.save();
    ctx.clip();
    ctx.fillStyle = app.skinShadow;
    ctx.globalAlpha = 0.32;
    ctx.fillRect(-13, -78, 7, 30);
    ctx.restore();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.moveTo(-12, -64);
    ctx.quadraticCurveTo(-12, -52, 0, -50);
    ctx.quadraticCurveTo(12, -52, 12, -64);
    ctx.quadraticCurveTo(12, -77, 0, -77);
    ctx.quadraticCurveTo(-12, -77, -12, -64);
    ctx.closePath();
    ctx.stroke();

    // Small ears
    ctx.fillStyle = app.skin;
    ctx.beginPath();
    ctx.arc(-12, -63, 2.8, 0, Math.PI * 2);
    ctx.arc(12, -63, 2.8, 0, Math.PI * 2);
    ctx.fill();

    // 8. Expressive Anime Eyes, Brows, Blush & Mouth
    ctx.fillStyle = '#2d1c1c';
    ctx.beginPath();
    ctx.ellipse(-4.5, -62.5, 2.1, 2.6, 0, 0, Math.PI * 2);
    ctx.ellipse(4.5, -62.5, 2.1, 2.6, 0, 0, Math.PI * 2);
    ctx.fill();
    // Tiny eye catchlights
    ctx.fillStyle = '#fff9eb';
    ctx.beginPath();
    ctx.arc(-5.1, -63.4, 0.85, 0, Math.PI * 2);
    ctx.arc(3.9, -63.4, 0.85, 0, Math.PI * 2);
    ctx.fill();

    // Eyebrows
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    if (opts.mood === 'annoyed') {
      ctx.moveTo(-7.5, -67.5);
      ctx.lineTo(-2.5, -66);
      ctx.moveTo(7.5, -67.5);
      ctx.lineTo(2.5, -66);
    } else if (opts.mood === 'confused') {
      ctx.moveTo(-7.5, -66.5);
      ctx.lineTo(-2.5, -68);
      ctx.moveTo(2.5, -66.5);
      ctx.lineTo(7.5, -67.5);
    } else {
      ctx.moveTo(-7, -67);
      ctx.lineTo(-2.5, -67.3);
      ctx.moveTo(2.5, -67.3);
      ctx.lineTo(7, -67);
    }
    ctx.stroke();

    // Glasses prop
    if (app.prop === 'glasses') {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.3;
      ctx.strokeRect(-8, -65.5, 6.5, 5);
      ctx.strokeRect(1.5, -65.5, 6.5, 5);
      ctx.beginPath();
      ctx.moveTo(-1.5, -63);
      ctx.lineTo(1.5, -63);
      ctx.stroke();
    }

    // Soft warm rosy blush
    ctx.fillStyle = 'rgba(218, 108, 92, 0.34)';
    ctx.beginPath();
    ctx.ellipse(-7, -58.5, 2.6, 1.5, 0, 0, Math.PI * 2);
    ctx.ellipse(7, -58.5, 2.6, 1.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Mouth
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    if (opts.mood === 'annoyed') {
      ctx.arc(0, -53, 3.2, Math.PI * 1.15, Math.PI * 1.85);
    } else if (opts.mood === 'happy') {
      ctx.arc(0, -56.5, 3.6, 0.15 * Math.PI, 0.85 * Math.PI);
    } else {
      ctx.moveTo(-2.5, -55);
      ctx.quadraticCurveTo(0, -54, 2.5, -55);
    }
    ctx.stroke();

    // 9. Layered Hair Bangs (matches anime silhouette!)
    if (app.hairStyle !== 'bald') {
      ctx.fillStyle = app.hair;
      ctx.beginPath();
      ctx.arc(0, -66, 13, Math.PI * 0.96, Math.PI * 2.04);
      if (app.hairStyle === 'messy') {
        // Textured spiky anime bangs (IMG_0222!)
        ctx.lineTo(10, -64);
        ctx.lineTo(6, -69);
        ctx.lineTo(2, -63);
        ctx.lineTo(-2, -69);
        ctx.lineTo(-6, -64);
        ctx.lineTo(-10, -67);
      } else if (app.hairStyle === 'bob') {
        ctx.lineTo(14, -55);
        ctx.lineTo(10, -56);
        ctx.lineTo(8, -68);
        ctx.lineTo(-8, -68);
        ctx.lineTo(-10, -56);
        ctx.lineTo(-14, -55);
      } else {
        ctx.lineTo(9, -68);
        ctx.quadraticCurveTo(0, -65, -9, -68);
      }
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    // 10. Signature Nepali Hats (Dhaka Topi, Wide Sunhat, Cap, Scarf, Goggles!)
    if (app.hat === 'topi') {
      ctx.save();
      ctx.translate(0, -76);
      ctx.rotate(-0.08);
      ctx.beginPath();
      ctx.moveTo(-11, 4);
      ctx.lineTo(-9, -8);
      ctx.lineTo(10, -6);
      ctx.lineTo(11, 4);
      ctx.closePath();
      ctx.fillStyle = '#9c3432';
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      // Woven Dhaka geometric diamonds
      ctx.fillStyle = '#f2cc6c';
      ctx.fillRect(-6, -4, 3.5, 3.5);
      ctx.fillRect(0, -5, 3.5, 3.5);
      ctx.fillRect(5.5, -3.5, 3, 3);
      ctx.restore();
    } else if (app.hat === 'sunhat') {
      // Wide-brim straw sunhat (directly inspired by IMG_0222!)
      ctx.fillStyle = '#ddb07c';
      ctx.beginPath();
      ctx.ellipse(0, -73, 24, 5.5, -0.04, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.7;
      ctx.stroke();
      roundRectPath(ctx, -11, -83, 22, 11, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#bd4e44';
      ctx.fillRect(-10, -75, 20, 3);
    } else if (app.hat === 'cap') {
      ctx.fillStyle = '#bf473e';
      ctx.beginPath();
      ctx.arc(0, -69, 13, Math.PI, 0);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillRect(2, -71, 16, 4);
    } else if (app.hat === 'scarf') {
      ctx.fillStyle = '#b54c58';
      ctx.beginPath();
      ctx.arc(0, -64, 14, Math.PI * 0.88, Math.PI * 2.12);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    } else if (app.hat === 'goggles') {
      roundRectPath(ctx, -10, -77, 20, 7, 3);
      ctx.fillStyle = '#733e34';
      ctx.fill();
      ctx.fillStyle = '#ebd09a';
      ctx.beginPath();
      ctx.arc(-5, -73.5, 3, 0, Math.PI * 2);
      ctx.arc(5, -73.5, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawDriver(ctx: CanvasRenderingContext2D, state: GameState): void {
    const dx = DRIVER_POS.x;
    const dy = DRIVER_POS.y;
    const driver = state.driver;
    const graying = driver.age >= 53;
    const steerOsc = state.settings.reducedMotion
      ? 0
      : Math.sin(driver.steeringPhase) * (state.atStop ? 1.0 : 3.2);
    const postureLeanRad = state.settings.reducedMotion
      ? 0
      : driver.postureLean * 0.085;
    const isShiftingGear = driver.state === 'PREPARING_TO_DEPART';
    const isBraking = driver.state === 'BRAKING';

    // Driver seat & dashboard
    roundRectPath(ctx, dx - 24, dy - 56, 15, 62, 5);
    ctx.fillStyle = '#47342f';
    ctx.fill();
    roundRectPath(ctx, dx + 26, dy - 32, 34, 48, 6);
    ctx.fillStyle = '#332829';
    ctx.fill();

    // Tall microbus floor gear stick (tilts forward when driver shifts into 1st gear during PREPARING_TO_DEPART!)
    const gearTilt = isShiftingGear ? 6 : state.atStop ? -3 : 3;
    ctx.strokeStyle = '#3b302f';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(dx + 14, dy - 16);
    ctx.lineTo(dx + 14 + gearTilt, dy - 42);
    ctx.stroke();
    ctx.fillStyle = '#c94938';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(dx + 14 + gearTilt, dy - 43, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Steering column & high angled microbus steering wheel (framed clearly above nose sill)
    ctx.strokeStyle = '#5c504d';
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(dx + 25, dy - 46);
    ctx.lineTo(dx + 38, dy - 30);
    ctx.stroke();
    // Steering wheel rim
    ctx.strokeStyle = '#2f2524';
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(dx + 16, dy - 59 + steerOsc * 0.55);
    ctx.lineTo(dx + 31, dy - 37 - steerOsc * 0.55);
    ctx.stroke();

    // Driver figure with subtle acceleration/braking posture lean & expression
    const driverExpr: 'happy' | 'calm' | 'confused' | 'annoyed' =
      driver.mood === 'grumpy' || isBraking
        ? 'annoyed'
        : driver.state === 'CRUISING' || driver.mood === 'happy'
          ? 'happy'
          : 'calm';

    const isPlayerDriving = state.career?.role === 'driver';
    ctx.save();
    ctx.translate(dx, dy);
    ctx.rotate(postureLeanRad);
    if (drawDriverSprite(ctx, steerOsc)) {
      ctx.restore();
      return;
    }
    this.drawAnimeFigure(
      ctx,
      isPlayerDriving
        ? {
            skin: '#e2ae8b',
            skinShadow: '#bf8a68',
            hair: '#291c1e',
            hairStyle: 'messy',
            top: '#342729',
            topShadow: '#211819',
            bottom: '#465263',
            accent: '#d94540',
            hat: 'none',
            prop: 'headphones',
          }
        : {
            skin: '#d49872',
            skinShadow: '#b07652',
            hair: graying ? '#d8d2ca' : '#291f20',
            hairStyle: 'short',
            top: driver.generation === 2 ? '#3d6e70' : '#853c38',
            topShadow: driver.generation === 2 ? '#294f52' : '#5e2724',
            bottom: '#33363d',
            accent: '#e3b354',
            hat: 'none',
            prop: 'none',
          },
      {
        mood: driverExpr,
        seated: true,
        raisingHand: false,
        holdingNote: false,
        wavePhase: 0,
      }
    );
    // Signature Maila Dai mustache (only when NPC driver is driving)
    if (!isPlayerDriving) {
      ctx.fillStyle = graying ? '#c4bdb4' : '#291f20';
      ctx.fillRect(-4, -57.5, 9, 2.4);
    }

    // Animated driver arms & hands gripping the high steering wheel (or shifting gear on departure!)
    const upperHandX = 20;
    const upperHandY = -53 + steerOsc * 0.65;
    const lowerHandX = isShiftingGear ? 14 + gearTilt : 27;
    const lowerHandY = isShiftingGear ? -43 : -41 - steerOsc * 0.6;

    ctx.strokeStyle = isPlayerDriving
      ? '#342729'
      : driver.generation === 2
        ? '#3d6e70'
        : '#853c38';
    ctx.lineWidth = 4.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(8, -44);
    ctx.lineTo(upperHandX, upperHandY);
    ctx.moveTo(7, -38);
    ctx.lineTo(lowerHandX, lowerHandY);
    ctx.stroke();

    ctx.fillStyle = '#d49872';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(upperHandX, upperHandY, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(lowerHandX, lowerHandY, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  private drawSpatialFeedback(
    ctx: CanvasRenderingContext2D,
    state: GameState
  ): void {
    const fb = state.spatialFeedback;
    if (!fb || fb.timer <= 0) return;

    const progress = 1 - fb.timer / Math.max(0.01, fb.maxTimer);
    const alpha = Math.max(0, Math.min(1, fb.timer / Math.max(0.01, fb.maxTimer)));

    ctx.save();
    if (fb.kind === 'reached_passenger') {
      const rx = 14 + progress * 14;
      const ry = 5 + progress * 4;
      ctx.strokeStyle = `rgba(246, 207, 112, ${(alpha * 0.78).toFixed(3)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(state.khalasiX, KHALASI_POS.y + 6, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (fb.kind === 'reached_doorway') {
      const rx = 18 + progress * 14;
      ctx.strokeStyle = `rgba(140, 212, 204, ${(alpha * 0.72).toFixed(3)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(DOORWAY_ZONE.entranceStandX + 6, DOORWAY_ZONE.interiorY + 7, rx, 6, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (fb.kind === 'blocked') {
      const rx = 14 + Math.sin(progress * Math.PI) * 6;
      ctx.strokeStyle = `rgba(232, 116, 107, ${(alpha * 0.85).toFixed(3)})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(fb.x, KHALASI_POS.y + 6, rx, 5.5, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (fb.kind === 'too_far' && typeof fb.targetX === 'number') {
      const dir = Math.sign(fb.targetX - fb.x);
      const reachEnd = fb.x + dir * Math.min(Math.abs(fb.targetX - fb.x) * 0.55, 68);
      ctx.setLineDash([5, 5]);
      ctx.strokeStyle = `rgba(246, 207, 112, ${(alpha * 0.72).toFixed(3)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(fb.x, KHALASI_POS.y + 4);
      ctx.lineTo(reachEnd, KHALASI_POS.y + 4);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  private drawKhalasi(ctx: CanvasRenderingContext2D, state: GameState): void {
    const kx = state.khalasiX;
    const ky = KHALASI_POS.y;
    const strideBob =
      state.khalasiMoving && !state.settings.reducedMotion
        ? Math.abs(Math.sin(this.t * 12)) * 4.5
        : 0;

    // Subtle aisle walk destination ring when click-to-walk is active
    if (state.khalasiTargetX !== null) {
      ctx.save();
      ctx.strokeStyle = state.pendingBlockedPassengerId
        ? 'rgba(232, 122, 98, 0.78)'
        : 'rgba(246, 207, 112, 0.72)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(state.khalasiTargetX, ky + 6, 14, 5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Soft grounded foot shadow anchored cleanly on the aisle floor (scales gently with stride!)
    const shadowScale = 1 - strideBob * 0.032;
    ctx.save();
    ctx.fillStyle = 'rgba(26, 15, 16, 0.4)';
    ctx.beginPath();
    ctx.ellipse(
      kx,
      ky + 7,
      15 * shadowScale,
      5 * shadowScale,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(kx, ky - strideBob);
    ctx.scale(state.khalasiFacing, 1);
    if (state.khalasiMoving && !state.settings.reducedMotion) {
      ctx.rotate(0.045);
    }
    const doorNear = kx >= DOORWAY_ZONE.proximityMinX;
    const pose: KhalasiPose =
      state.khalasiActionTimer > 0
        ? doorNear
          ? 'lean'
          : 'change'
        : doorNear
          ? 'shout'
          : 'count';
    if (drawKhalasiSprite(ctx, pose)) {
      ctx.restore();
      return;
    }
    const isAiAssistant = state.career?.role === 'driver';
    this.drawAnimeFigure(
      ctx,
      isAiAssistant
        ? {
            skin: '#d9a480',
            skinShadow: '#b5805e',
            hair: '#261b1c',
            hairStyle: 'short',
            top: '#326a6d',
            topShadow: '#234c4e',
            bottom: '#3a424d',
            accent: '#f0b84a',
            hat: 'cap',
            prop: 'none',
          }
        : {
            skin: '#e2ae8b',
            skinShadow: '#bf8a68',
            hair: '#291c1e',
            hairStyle: 'messy',
            top: '#342729',
            topShadow: '#211819',
            bottom: '#465263',
            accent: '#d94540',
            hat: 'none',
            prop: 'headphones',
          },
      {
        mood: 'happy',
        seated: false,
        raisingHand: state.khalasiActionTimer > 0,
        holdingNote: false,
        wavePhase: this.t * 16,
      }
    );
    ctx.restore();
  }

  private drawInteractionEffects(
    ctx: CanvasRenderingContext2D,
    state: GameState
  ): void {
    if (!state.interactionEffects || state.interactionEffects.length === 0) return;

    for (const fx of state.interactionEffects) {
      const raw = 1 - fx.timer / Math.max(0.01, fx.maxTimer);
      const t = Math.max(0, Math.min(1, raw));
      const fade = t < 0.72 ? 1 : Math.max(0, (1 - t) / 0.28);

      const x = fx.fromX + (fx.toX - fx.fromX) * t;
      const arcLift = Math.sin(t * Math.PI) * 24;
      const y = fx.fromY + (fx.toY - fx.fromY) * t - arcLift;

      ctx.save();
      ctx.globalAlpha = fade;

      if (fx.kind === 'note_received' || fx.kind === 'change_given') {
        // Flying Nepali rupee note along a smooth hand-to-hand arc
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate((fx.kind === 'note_received' ? -0.25 : 0.25) * (1 - t));
        roundRectPath(ctx, -11, -6, 22, 12, 2.5);
        ctx.fillStyle = fx.kind === 'note_received' ? '#cfe6cd' : '#f7dfa8';
        ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.fillStyle = fx.kind === 'note_received' ? '#2e6b38' : '#9c5a2c';
        ctx.fillRect(-4, -3, 8, 6);
        ctx.restore();

        // Crisp subtle value tag rising above the handoff
        const label = formatNepali(fx.label, state.settings.nepaliScript ?? 'roman');
        ctx.font = '800 11px Plus Jakarta Sans, sans-serif';
        ctx.textAlign = 'center';
        const tw = Math.max(46, ctx.measureText(label).width + 12);
        roundRectPath(ctx, x - tw / 2, y - 26, tw, 17, 6);
        ctx.fillStyle =
          fx.kind === 'note_received'
            ? 'rgba(34, 74, 44, 0.92)'
            : 'rgba(138, 84, 34, 0.92)';
        ctx.fill();
        ctx.fillStyle = '#fff8e8';
        ctx.fillText(label, x, y - 14);
        ctx.textAlign = 'left';
      } else if (fx.kind === 'help_thanks') {
        const floatY = fx.fromY - t * 24;
        // Soft warm golden sparkle ring
        ctx.strokeStyle = 'rgba(246, 207, 112, 0.9)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(fx.fromX, floatY, 8 + t * 8, 0, Math.PI * 2);
        ctx.stroke();

        const label = formatNepali(fx.label, state.settings.nepaliScript ?? 'roman');
        ctx.font = '800 10.5px Plus Jakarta Sans, sans-serif';
        ctx.textAlign = 'center';
        const tw = Math.max(54, ctx.measureText(label).width + 14);
        roundRectPath(ctx, fx.fromX - tw / 2, floatY - 22, tw, 17, 6);
        ctx.fillStyle = 'rgba(42, 92, 102, 0.92)';
        ctx.fill();
        ctx.fillStyle = '#fdf4de';
        ctx.fillText(label, fx.fromX, floatY - 10);
        ctx.textAlign = 'left';
      } else if (fx.kind === 'dispute') {
        const floatY = fx.fromY - t * 18;
        const label = formatNepali(fx.label, state.settings.nepaliScript ?? 'roman');
        ctx.font = '800 10.5px Plus Jakarta Sans, sans-serif';
        ctx.textAlign = 'center';
        const tw = Math.max(50, ctx.measureText(label).width + 14);
        roundRectPath(ctx, fx.fromX - tw / 2, floatY - 20, tw, 17, 6);
        ctx.fillStyle = 'rgba(150, 44, 34, 0.94)';
        ctx.fill();
        ctx.fillStyle = '#fff2eb';
        ctx.fillText(label, fx.fromX, floatY - 8);
        ctx.textAlign = 'left';
      }

      ctx.restore();
    }
  }

  private drawCabinDog(ctx: CanvasRenderingContext2D, x: number, y: number): void {
    ctx.save();
    ctx.translate(x, y);
    // Warm reddish-brown dog body & head (from IMG_0222!)
    ctx.fillStyle = '#bd6142';
    roundRectPath(ctx, -12, -20, 24, 22, 9);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.9;
    ctx.stroke();
    // Floppy ears
    ctx.fillStyle = '#8f3f27';
    roundRectPath(ctx, -16, -16, 6, 13, 3);
    ctx.fill();
    ctx.stroke();
    roundRectPath(ctx, 10, -16, 6, 12, 3);
    ctx.fill();
    ctx.stroke();
    // Warm snout
    ctx.fillStyle = '#d47c5b';
    ctx.beginPath();
    ctx.ellipse(2, -7, 6, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Soulful eyes & shiny nose
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(-2.5, -12.5, 2, 0, Math.PI * 2);
    ctx.arc(6.5, -12.5, 2, 0, Math.PI * 2);
    ctx.arc(2.5, -8, 2.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff8eb';
    ctx.beginPath();
    ctx.arc(-3.1, -13.1, 0.7, 0, Math.PI * 2);
    ctx.arc(5.9, -13.1, 0.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawCurbCommuters(
    ctx: CanvasRenderingContext2D,
    state: GameState,
    layer: 'far' | 'near'
  ): void {
    for (const c of state.curbCommuters as CurbCommuter[]) {
      const cy =
        typeof c.y === 'number'
          ? c.y
          : c.intent !== 'walking_by' && c.intent !== 'refused' && c.x >= 645
            ? WORLD_Y.waitingArea
            : WORLD_Y.farSidewalkWalk;
      if (getCommuterRenderLayer(cy) !== layer) continue;

      // Smooth perspective scale between far sidewalk (378) and boarding apron (448)
      const depthT = Math.max(
        0,
        Math.min(1, (cy - WORLD_Y.farSidewalkWalk) / (WORLD_Y.boardingApron - WORLD_Y.farSidewalkWalk))
      );
      const figScale = 0.86 + depthT * 0.14;

      const hovered = this.hover?.kind === 'curb' && this.hover.id === c.id;
      const isWalking =
        c.intent === 'walking_by' ||
        c.intent === 'refused' ||
        c.intent === 'boarding' ||
        c.intent === 'exited' ||
        (c.intent === 'waiting_for_route' && Math.abs(c.x - 758) > 55);
      const bob =
        isWalking && !state.settings.reducedMotion
          ? Math.abs(Math.sin(this.t * 9 + c.x * 0.06)) * 3.5
          : 0;

      // Grounded sidewalk/apron shadow
      ctx.fillStyle =
        layer === 'far' ? 'rgba(24, 14, 15, 0.24)' : 'rgba(24, 14, 15, 0.34)';
      ctx.beginPath();
      ctx.ellipse(
        c.x,
        cy + 6 * figScale,
        14 * figScale,
        4.5 * figScale,
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();

      ctx.save();
      ctx.translate(c.x, cy - bob * figScale);
      ctx.scale(figScale, figScale);
      if (hovered) {
        ctx.fillStyle = 'rgba(255, 236, 184, 0.28)';
        ctx.beginPath();
        ctx.ellipse(0, -38, 25, 44, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.scale(c.lookingAtBus ? -1 : c.walkDir, 1);
      this.drawAnimeFigure(ctx, c.appearance, {
        mood: c.intent === 'refused' ? 'annoyed' : c.intent === 'exited' ? 'happy' : 'calm',
        seated: false,
        raisingHand:
          c.waving &&
          c.intent === 'waiting_for_route' &&
          (Math.abs(c.x - 758) <= 135 || c.lookingAtBus),
        holdingNote: false,
        wavePhase: this.t * 6.5 + c.x * 0.1,
      });
      ctx.restore();
      ctx.save();
      if (c.intent === 'waiting_for_route' && c.x >= 650 && !state.paused) {
        // Hail marker: a bobbing gold arrow + patience ring so the khalasi can spot who wants a ride
        const hy = cy - 108 - Math.sin(this.t * 5 + c.x) * 4;
        const frac = Math.max(0, Math.min(1, c.boardingPatience / 40));
        ctx.translate(c.x, hy);
        ctx.fillStyle = 'rgba(36, 24, 25, 0.82)';
        ctx.beginPath();
        ctx.arc(0, 0, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = frac > 0.35 ? '#f4be55' : '#e85d52';
        ctx.beginPath();
        ctx.arc(0, 0, 11, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
        ctx.stroke();
        ctx.fillStyle = '#fff4dc';
        ctx.font = '800 14px Plus Jakarta Sans, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('✋', 0, 1);
      }
      ctx.restore();
      ctx.save();
      ctx.translate(c.x, cy - bob * figScale);
      ctx.scale(figScale, figScale);
      ctx.scale(c.lookingAtBus ? -1 : c.walkDir, 1);
      if (c.activityProp === 'shopping_bags' && c.appearance.prop === 'none') {
        ctx.fillStyle = '#c96249';
        roundRectPath(ctx, 11, -22, 10, 13, 2.5);
        ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.3;
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawNotices(ctx: CanvasRenderingContext2D, state: GameState): void {
    const script = state.settings.nepaliScript ?? 'roman';
    for (const n of state.notices) {
      const alpha = Math.min(1, (n.life / n.maxLife) * 1.4);
      const label = formatNepali(n.text, script);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = '700 15px Plus Jakarta Sans, sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#241618';
      ctx.strokeText(label, n.x, n.y);
      ctx.fillStyle = n.color;
      ctx.fillText(label, n.x, n.y);
      ctx.restore();
    }
  }

  private drawRain(ctx: CanvasRenderingContext2D): void {
    ctx.strokeStyle = 'rgba(210, 228, 244, 0.34)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 52; i++) {
      const rx = posMod(i * 73 - this.t * 260, LOGICAL_W + 80) - 40;
      const ry = posMod(i * 49 + this.t * 450, LOGICAL_H);
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 9, ry + 20);
      ctx.stroke();
    }
    // Subtle raindrop splashes on wet Kathmandu asphalt
    ctx.strokeStyle = 'rgba(216, 232, 246, 0.28)';
    ctx.lineWidth = 1.1;
    for (let i = 0; i < 14; i++) {
      const sx = posMod(i * 91 + Math.floor(this.t * 6) * 29, LOGICAL_W - 40) + 20;
      const sy = 432 + ((i * 37) % 98);
      const r = 2 + posMod(this.t * 14 + i * 0.7, 5);
      ctx.beginPath();
      ctx.ellipse(sx, sy, r * 1.8, r * 0.55, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}
