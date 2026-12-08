import { getLocationByIndex } from '../data/kathmanduLocations';
import { KATHMANDU_STOPS } from '../data/routes';
import type { GameState, KathmanduStopId } from '../types';
import { WAITING_ZONE, WORLD_Y } from '../world/WorldGeometry';

function posMod(n: number, m: number): number {
  return ((n % m) + m) % m;
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

export interface SceneryPalette {
  bldgA: string;
  bldgB: string;
  bldgC: string;
  winLit: string;
  isLowLight: boolean;
}

/**
 * Draws a Devanagari Nepali shop signboard neatly mounted on a Kathmandu facade.
 */
function drawSignboard(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  bg: string,
  text: string,
  textColor = '#faf2df'
): void {
  roundRect(ctx, x, y, w, h, 3);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.strokeStyle = 'rgba(42, 26, 24, 0.55)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = textColor;
  ctx.font = '700 10px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(text, x + w / 2, y + h - 5, w - 8);
  ctx.textAlign = 'left';
}

/**
 * Draws one location-authentic Kathmandu street block (`cityTile = 860px`).
 * Smoothly transitions between `currentStopIndex` and `nextStopIndex` as `segmentProgress`
 * advances so the world scrolls continuously without abrupt background swaps.
 */
export function drawKathmanduCorridorStreetscape(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  pal: SceneryPalette,
  logicalW: number
): void {
  const cityTile = 860;
  const cityShift = posMod(state.worldScroll * 0.42, cityTile);
  const currentLoc = getLocationByIndex(state.currentStopIndex);
  const nextLoc = getLocationByIndex(state.nextStopIndex);

  // Continuous zone selection per scrolling tile: ahead tiles adopt nextStop once past 55% of segment
  const tileIndexBase = Math.floor((state.worldScroll * 0.42) / cityTile);

  let idx = 0;
  for (let ox = -cityShift - 160; ox < logicalW + 240; ox += cityTile) {
    const useNext = state.segmentProgress >= 0.55 && idx >= 1;
    const loc = useNext ? nextLoc : currentLoc;
    const stopId: KathmanduStopId = loc.id;
    const tileSeed = tileIndexBase + idx;
    idx += 1;

    const baseY = WORLD_Y.farSidewalkTop + 10; // 374
    const signs = loc.signTexts;

    if (stopId === 'kalanki') {
      // KALANKI (कलंकी): Ring Road concrete overpass/underpass arch, busy transport ticket counters, dense junction
      // 1. Concrete Ring Road Overpass Pillar & Retaining Wall
      ctx.fillStyle = '#8b837b';
      ctx.fillRect(ox + 16, 250, 224, baseY - 250);
      ctx.fillStyle = '#6f6963';
      ctx.fillRect(ox + 16, 244, 224, 14);
      // Yellow/black Kathmandu junction hazard stripes on overpass edge
      for (let s = 0; s < 8; s++) {
        ctx.fillStyle = s % 2 === 0 ? '#e3b848' : '#2d2627';
        ctx.fillRect(ox + 22 + s * 26, 258, 22, 6);
      }
      // Underpass tunnel arch opening
      ctx.fillStyle = '#332b2d';
      roundRect(ctx, ox + 58, 294, 138, 80, 18);
      ctx.fill();
      drawSignboard(ctx, ox + 52, 268, 152, 20, '#2a5a6e', 'कलंकी अण्डरपास · रिङरोड');

      // 2. Multi-storey Transport Ticket Counter & Hotel Himal
      ctx.fillStyle = loc.buildingPalette[0];
      ctx.fillRect(ox + 260, 148, 178, baseY - 148);
      ctx.fillStyle = 'rgba(42, 26, 24, 0.18)';
      ctx.fillRect(ox + 412, 148, 26, baseY - 148);
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 4; c++) {
          ctx.fillStyle = pal.winLit;
          ctx.fillRect(ox + 276 + c * 36, 168 + r * 38, 22, 24);
        }
      }
      drawSignboard(ctx, ox + 272, 286, 154, 20, '#b5493a', signs[1]);
      // Rolling shop shutters
      ctx.fillStyle = '#4e6f73';
      ctx.fillRect(ox + 274, 314, 68, 58);
      ctx.fillStyle = '#3a575b';
      ctx.fillRect(ox + 354, 314, 68, 58);

      // 3. Busy Corner Kirana & Chiya Nasta Block
      ctx.fillStyle = loc.buildingPalette[1];
      ctx.fillRect(ox + 458, 172, 194, baseY - 172);
      for (let c = 0; c < 4; c++) {
        ctx.fillStyle = pal.winLit;
        ctx.fillRect(ox + 474 + c * 42, 196, 24, 28);
        ctx.fillRect(ox + 474 + c * 42, 238, 24, 26);
      }
      drawSignboard(ctx, ox + 472, 278, 166, 20, '#37675f', signs[2]);
      // Awning stripes
      for (let s = 0; s < 6; s++) {
        ctx.fillStyle = s % 2 === 0 ? '#c45b3b' : '#f2dfc0';
        ctx.fillRect(ox + 468 + s * 29, 304, 29, 16);
      }

      // 4. Waiting microbus bay board & rooftop water tanks
      ctx.fillStyle = loc.buildingPalette[2];
      ctx.fillRect(ox + 676, 190, 150, baseY - 190);
      ctx.fillStyle = '#2d2426';
      roundRect(ctx, ox + 706, 164, 26, 26, 4);
      ctx.fill();
      drawSignboard(ctx, ox + 688, 294, 126, 20, '#395a73', signs[0]);
    } else if (stopId === 'balkhu') {
      // BALKHU (बल्खु): Balkhu Khola river water & concrete bridge railing + vibrant Tarkari Bazaar stalls
      // 1. Balkhu Khola River Channel & Concrete Bridge Parapet
      ctx.fillStyle = '#4b6e78'; // river water visible below bridge railing
      ctx.fillRect(ox + 18, 302, 250, 72);
      // Gentle water ripples
      ctx.strokeStyle = 'rgba(215, 235, 242, 0.38)';
      ctx.lineWidth = 1.6;
      for (let w = 0; w < 5; w++) {
        const wy = 318 + w * 11;
        ctx.beginPath();
        ctx.moveTo(ox + 34 + w * 24, wy);
        ctx.lineTo(ox + 92 + w * 24, wy);
        ctx.stroke();
      }
      // Concrete bridge piers & steel railing
      ctx.fillStyle = '#b4aba0';
      ctx.fillRect(ox + 18, 290, 250, 14);
      ctx.fillStyle = '#999086';
      for (let p = 0; p < 7; p++) {
        ctx.fillRect(ox + 26 + p * 38, 292, 8, 82);
      }
      drawSignboard(ctx, ox + 78, 264, 126, 20, '#2e695c', 'बल्खु पुल · खोला');

      // 2. Balkhu Tarkari Wholesale Market Canopy & Produce Mounds
      ctx.fillStyle = loc.buildingPalette[0];
      ctx.fillRect(ox + 286, 184, 236, baseY - 184);
      // Corrugated tin market roof canopy
      ctx.fillStyle = '#4f7a65';
      ctx.beginPath();
      ctx.moveTo(ox + 274, 290);
      ctx.lineTo(ox + 534, 290);
      ctx.lineTo(ox + 522, 266);
      ctx.lineTo(ox + 286, 266);
      ctx.closePath();
      ctx.fill();
      drawSignboard(ctx, ox + 318, 236, 174, 22, '#3a6e54', signs[0]);
      // Colorful produce mounds (saag, cauliflower, tomatoes, oranges)
      const produceColors = ['#589448', '#f2e8cf', '#cf4e42', '#e88b35', '#76a64c'];
      for (let m = 0; m < 5; m++) {
        ctx.fillStyle = produceColors[m];
        ctx.beginPath();
        ctx.arc(ox + 314 + m * 44, 348, 16, Math.PI, 0);
        ctx.fill();
      }
      ctx.fillStyle = '#7a5236';
      ctx.fillRect(ox + 294, 348, 218, 22);

      // 3. Roadside Chiya Khaja Ghar & Dairy
      ctx.fillStyle = loc.buildingPalette[1];
      ctx.fillRect(ox + 544, 174, 152, baseY - 174);
      for (let c = 0; c < 3; c++) {
        ctx.fillStyle = pal.winLit;
        ctx.fillRect(ox + 562 + c * 40, 198, 22, 28);
        ctx.fillRect(ox + 562 + c * 40, 240, 22, 26);
      }
      drawSignboard(ctx, ox + 556, 282, 128, 20, '#b5563c', signs[2]);

      // 4. Lush Riverbank Banyan Tree
      ctx.fillStyle = '#436e4b';
      ctx.beginPath();
      ctx.arc(ox + 766, 268, 46, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#57875e';
      ctx.beginPath();
      ctx.arc(ox + 788, 254, 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#594033';
      ctx.fillRect(ox + 758, 308, 16, 66);
    } else if (stopId === 'teku') {
      // TEKU (टेकु): Older Newari brick urban houses, carved wood windows, metal auto workshops & hardware shutters
      // 1. Classic Newari Red-Brick Townhouse with Jhingati sloped roof & carved wooden windows
      ctx.fillStyle = '#9e5c45';
      ctx.fillRect(ox + 20, 152, 164, baseY - 152);
      ctx.fillStyle = '#6b3329';
      ctx.beginPath();
      ctx.moveTo(ox + 8, 160);
      ctx.lineTo(ox + 102, 128);
      ctx.lineTo(ox + 196, 160);
      ctx.closePath();
      ctx.fill();
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 3; c++) {
          const wx = ox + 36 + c * 44;
          const wy = 176 + r * 42;
          ctx.fillStyle = '#452820';
          ctx.fillRect(wx - 3, wy - 3, 28, 30);
          ctx.fillStyle = pal.winLit;
          ctx.fillRect(wx + 2, wy + 2, 18, 20);
        }
      }
      drawSignboard(ctx, ox + 32, 306, 140, 20, '#7a3b2e', signs[3]);

      // 2. Teku Auto Workshop & Spare Parts Garage (iconic rolling shutters + tire stack!)
      ctx.fillStyle = '#b49474';
      ctx.fillRect(ox + 204, 198, 214, baseY - 198);
      drawSignboard(ctx, ox + 216, 212, 190, 22, '#2d526b', signs[0]);
      // Open dark workshop bay + half-rolled shutter
      ctx.fillStyle = '#2d2628';
      ctx.fillRect(ox + 224, 260, 88, 112);
      ctx.fillStyle = '#6e7b82';
      ctx.fillRect(ox + 224, 260, 88, 34);
      // Second shutter closed
      ctx.fillStyle = '#5c7275';
      ctx.fillRect(ox + 324, 260, 80, 112);
      ctx.strokeStyle = 'rgba(34, 26, 28, 0.45)';
      ctx.lineWidth = 1.2;
      for (let ry = 272; ry < 368; ry += 10) {
        ctx.beginPath();
        ctx.moveTo(ox + 324, ry);
        ctx.lineTo(ox + 404, ry);
        ctx.stroke();
      }
      // Spare tire stack outside workshop
      ctx.fillStyle = '#231c1e';
      ctx.fillRect(ox + 206, 342, 16, 30);

      // 3. Hardware & Purja Bhandar Commercial Facade + Small Temple Shrine
      ctx.fillStyle = '#a87858';
      ctx.fillRect(ox + 438, 174, 168, baseY - 174);
      for (let c = 0; c < 3; c++) {
        ctx.fillStyle = pal.winLit;
        ctx.fillRect(ox + 458 + c * 46, 200, 26, 28);
        ctx.fillRect(ox + 458 + c * 46, 240, 26, 26);
      }
      drawSignboard(ctx, ox + 452, 282, 140, 20, '#a85234', signs[1]);

      // Small Kathmandu Pagoda Shrine beside Teku Dovan
      ctx.fillStyle = '#7d463c';
      ctx.fillRect(ox + 642, 232, 108, baseY - 232);
      ctx.fillStyle = '#5c2822';
      ctx.beginPath();
      ctx.moveTo(ox + 624, 240);
      ctx.lineTo(ox + 696, 204);
      ctx.lineTo(ox + 768, 240);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(ox + 642, 204);
      ctx.lineTo(ox + 696, 174);
      ctx.lineTo(ox + 750, 204);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#e8ba58';
      ctx.fillRect(ox + 693, 152, 6, 24);
    } else if (stopId === 'ratnapark') {
      // RATNAPARK (रत्नपार्क): Ghantaghar clock tower silhouette, iconic green park iron fence, trees & transit hub
      // 1. Recognizable Ghantaghar Clock Tower rising behind Ratnapark trees!
      ctx.fillStyle = '#dcd0ba';
      ctx.fillRect(ox + 84, 92, 52, 210);
      ctx.fillStyle = '#7a3b34';
      ctx.beginPath();
      ctx.moveTo(ox + 76, 94);
      ctx.lineTo(ox + 110, 60);
      ctx.lineTo(ox + 144, 94);
      ctx.closePath();
      ctx.fill();
      // White clock face & hands
      ctx.fillStyle = '#fff9eb';
      ctx.beginPath();
      ctx.arc(ox + 110, 128, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#2d2325';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(ox + 110, 128);
      ctx.lineTo(ox + 110, 118);
      ctx.moveTo(ox + 110, 128);
      ctx.lineTo(ox + 119, 130);
      ctx.stroke();

      // 2. Ratnapark Lush Trees & Iconic Dark-Green Iron Park Fence
      for (let t = 0; t < 4; t++) {
        const tx = ox + 50 + t * 84;
        ctx.fillStyle = t % 2 === 0 ? '#3e6e50' : '#4f7f5e';
        ctx.beginPath();
        ctx.arc(tx, 276 - (t % 2) * 14, 42, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#5c4234';
        ctx.fillRect(tx - 6, 306, 12, 68);
      }
      // Iconic green iron park railing along Ratnapark perimeter
      ctx.fillStyle = '#2c5947';
      ctx.fillRect(ox + 16, 336, 336, 6);
      ctx.fillRect(ox + 16, 362, 336, 12);
      for (let r = 0; r < 22; r++) {
        ctx.fillRect(ox + 22 + r * 15, 336, 3, 30);
      }
      drawSignboard(ctx, ox + 124, 308, 136, 22, '#245848', signs[0]);

      // 3. Bustling Commercial Bookshop & New Road Buildings
      ctx.fillStyle = loc.buildingPalette[0];
      ctx.fillRect(ox + 372, 148, 198, baseY - 148);
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 4; c++) {
          ctx.fillStyle = pal.winLit;
          ctx.fillRect(ox + 390 + c * 42, 168 + r * 38, 24, 26);
        }
      }
      drawSignboard(ctx, ox + 388, 286, 166, 20, '#3a5c78', signs[1]);
      ctx.fillStyle = '#4c6d70';
      ctx.fillRect(ox + 386, 314, 170, 58);

      // 4. Overhead Pedestrian Skybridge Pillar & Transit Building
      ctx.fillStyle = loc.buildingPalette[2];
      ctx.fillRect(ox + 594, 164, 176, baseY - 164);
      drawSignboard(ctx, ox + 608, 278, 148, 20, '#9c4c3e', signs[2]);
      // Overhead skybridge steel beam
      ctx.fillStyle = '#5d6b73';
      ctx.fillRect(ox + 584, 196, 240, 18);
      ctx.fillStyle = '#2d4d5c';
      drawSignboard(ctx, ox + 640, 194, 130, 20, '#2a5663', 'रत्नपार्क · आकाशे पुल');
    } else {
      // KOTESHWAR (कोटेश्वर): Wide Arniko Highway overhead directional gantry, modern glass/concrete commercial strip
      // 1. Arniko Highway Overhead Blue Directional Gantry
      ctx.fillStyle = '#6c757d';
      ctx.fillRect(ox + 38, 184, 12, baseY - 184);
      ctx.fillRect(ox + 264, 184, 12, baseY - 184);
      ctx.fillRect(ox + 38, 184, 238, 12);
      drawSignboard(ctx, ox + 60, 166, 194, 34, '#215475', 'कोटेश्वर चोक · भक्तपुर · बनेपा', '#ffffff');

      // 2. Modern Commercial Complex (Glass & Concrete)
      ctx.fillStyle = loc.buildingPalette[0];
      ctx.fillRect(ox + 300, 146, 206, baseY - 146);
      ctx.fillStyle = '#5e7e8f';
      for (let r = 0; r < 3; r++) {
        ctx.fillRect(ox + 318, 168 + r * 38, 170, 24);
      }
      drawSignboard(ctx, ox + 316, 286, 174, 20, '#c46b2d', signs[2]);
      ctx.fillStyle = '#485d69';
      ctx.fillRect(ox + 318, 314, 170, 58);

      // 3. Mobile Center & Ticket Counter Plaza
      ctx.fillStyle = loc.buildingPalette[1];
      ctx.fillRect(ox + 530, 168, 184, baseY - 168);
      for (let c = 0; c < 4; c++) {
        ctx.fillStyle = pal.winLit;
        ctx.fillRect(ox + 548 + c * 38, 192, 22, 28);
        ctx.fillRect(ox + 548 + c * 38, 236, 22, 26);
      }
      drawSignboard(ctx, ox + 544, 280, 154, 20, '#2c645a', signs[3]);

      // 4. Eastern Transit Corridor Corner Tree & Pole
      ctx.fillStyle = '#4a7051';
      ctx.beginPath();
      ctx.arc(ox + 774, 280, 38, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#574034';
      ctx.fillRect(ox + 768, 312, 12, 62);
    }

    // Kathmandu streetlamp & sagging overhead wires (consistent across corridor)
    ctx.fillStyle = '#362a2c';
    ctx.fillRect(ox + 408, 168, 5, baseY - 168);
    ctx.fillRect(ox + 408, 168, 22, 4);
    if (pal.isLowLight) {
      ctx.fillStyle = 'rgba(255, 212, 120, 0.28)';
      ctx.beginPath();
      ctx.arc(ox + 428, 176, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffe599';
      ctx.fillRect(ox + 424, 172, 8, 5);
    }

    // Subtle prayer flags on alternate tiles for authentic Valley atmosphere
    if (tileSeed % 2 === 0 && stopId !== 'koteshwor') {
      const flagColors = ['#4d7ea8', '#f5ebd6', '#c45147', '#558c63', '#e5b855'];
      ctx.strokeStyle = 'rgba(56, 36, 35, 0.35)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(ox + 188, 188);
      ctx.quadraticCurveTo(ox + 260, 208, ox + 332, 188);
      ctx.stroke();
      for (let f = 0; f < 9; f++) {
        ctx.fillStyle = flagColors[f % flagColors.length];
        ctx.fillRect(ox + 196 + f * 14, 190 + Math.sin((f / 8) * Math.PI) * 10, 8, 9);
      }
    }
  }

  // Recognizable Roadside Bus-Stop Waiting Shelter & Devanagari Stop Sign (visible at stops & final approach!)
  const showShelter = state.atStop || state.segmentProgress >= 0.84;
  if (showShelter && !state.isMidRouteStop) {
    const stop = state.atStop
      ? KATHMANDU_STOPS[state.currentStopIndex]
      : KATHMANDU_STOPS[state.nextStopIndex];
    const slideOffset = state.atStop
      ? 0
      : Math.max(0, (1 - (state.segmentProgress - 0.84) / 0.16) * 260);
    const sx = WAITING_ZONE.shelterX + slideOffset;

    ctx.save();
    // Bus-stop canopy roof & metal posts
    ctx.fillStyle = '#315457';
    roundRect(ctx, sx - 58, 250, 122, 14, 4);
    ctx.fill();
    ctx.strokeStyle = '#241819';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = '#47413f';
    ctx.fillRect(sx - 50, 264, 5, 118);
    ctx.fillRect(sx + 52, 264, 5, 118);
    // Back glass/board panel
    ctx.fillStyle = 'rgba(42, 68, 72, 0.32)';
    ctx.fillRect(sx - 45, 270, 97, 84);
    // Wooden waiting bench
    ctx.fillStyle = '#8f5d38';
    roundRect(ctx, sx - 44, 346, 94, 10, 3);
    ctx.fill();
    ctx.fillStyle = '#453530';
    ctx.fillRect(sx - 38, 356, 5, 24);
    ctx.fillRect(sx + 40, 356, 5, 24);

    // Classic Kathmandu Bus Stop Post & Devanagari Board
    const postX = WAITING_ZONE.signPostX + slideOffset;
    ctx.fillStyle = '#382a2a';
    ctx.fillRect(postX, 224, 6, 158);
    roundRect(ctx, postX - 44, 190, 92, 36, 6);
    ctx.fillStyle = '#2f5f63';
    ctx.fill();
    ctx.strokeStyle = '#f2e4cc';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#faf0dc';
    ctx.font = '700 11.5px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(stop.nepaliName, postX + 2, 206);
    ctx.font = '600 9.5px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = '#f5d27b';
    ctx.fillText(`बस स्टप · ${stop.name}`, postX + 2, 220);
    ctx.textAlign = 'left';
    ctx.restore();
  }
}
