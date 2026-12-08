import {
  getCareerRankOrder,
  sanitizeBusName,
  sanitizeColor,
  sanitizeDisplayName,
  sanitizePlayerId,
  sortLeaderboardRecords,
  validateJourneyReceipt,
} from '../game/systems/leaderboardValidator';
import type { CareerStageId } from '../game/types';
import {
  getIsoWeekKey,
  getMonthKey,
  parseCategory,
  type DatabaseStatus,
  type LeaderboardStore,
} from './leaderboardStore';

const RATE_WINDOW_MS = 60_000;
const RATE_MAX_WRITES = 45;
const MAX_JSON_BYTES = 65_536;

export interface ApiHandlerContext {
  store: LeaderboardStore | null;
  externalDatabaseConfigured: boolean;
  databaseStatus: DatabaseStatus;
  databaseReason?: string;
  rateLimitHits?: Map<string, number[]>;
}

const defaultRateLimitHits = new Map<string, number[]>();

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

function getClientIp(request: Request): string {
  return (
    request.headers.get('cf-connecting-ip') ||
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    'unknown'
  );
}

function checkRateLimit(request: Request, hitsMap: Map<string, number[]>): boolean {
  const ip = getClientIp(request);
  const now = Date.now();
  const prev = (hitsMap.get(ip) ?? []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (prev.length >= RATE_MAX_WRITES) {
    hitsMap.set(ip, prev);
    return false;
  }
  prev.push(now);
  hitsMap.set(ip, prev);
  return true;
}

async function readJsonBody(
  request: Request
): Promise<{ ok: true; data: Record<string, unknown> } | { ok: false; status: number; reason: string }> {
  const contentLength = Number(request.headers.get('content-length') ?? '0');
  if (Number.isFinite(contentLength) && contentLength > MAX_JSON_BYTES) {
    return { ok: false, status: 413, reason: 'Request payload too large.' };
  }

  let rawText = '';
  try {
    rawText = await request.text();
  } catch {
    return { ok: false, status: 400, reason: 'Unable to read request body.' };
  }

  if (rawText.length > MAX_JSON_BYTES) {
    return { ok: false, status: 413, reason: 'Request payload too large.' };
  }

  try {
    const parsed = JSON.parse(rawText) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, status: 400, reason: 'Expected JSON object payload.' };
    }
    return { ok: true, data: parsed as Record<string, unknown> };
  } catch {
    return { ok: false, status: 400, reason: 'Malformed JSON body.' };
  }
}

/**
 * Web-Standard Request -> Response router for all /api/* endpoints.
 * Runs natively inside Cloudflare Workers and can be tested without Express or sockets.
 */
export async function handleLeaderboardApiRequest(
  request: Request,
  ctx: ApiHandlerContext
): Promise<Response> {
  const url = new URL(request.url);
  const pathname = url.pathname.replace(/\/+$/, '') || '/';
  const method = request.method.toUpperCase();
  const hitsMap = ctx.rateLimitHits ?? defaultRateLimitHits;

  if (pathname === '/api/health' && method === 'GET') {
    return jsonResponse({
      ok: true,
      service: 'khalasi-leaderboard-api',
      storageBackend: ctx.store ? ctx.store.backendName : 'unconfigured',
      externalDatabaseConfigured: ctx.externalDatabaseConfigured,
      databaseStatus: ctx.databaseStatus,
      ...(ctx.databaseReason ? { databaseReason: ctx.databaseReason } : {}),
    });
  }

  if (!ctx.store) {
    return jsonResponse(
      {
        ok: false,
        error: 'Leaderboard database is not configured yet.',
        reason: 'Leaderboard database is not configured yet.',
      },
      503
    );
  }

  if (pathname === '/api/leaderboard' && method === 'GET') {
    try {
      const category = parseCategory(url.searchParams.get('category'));
      const queryPlayerId = sanitizePlayerId(url.searchParams.get('playerId'));
      const rawQ = url.searchParams.get('q');
      const searchQ = rawQ ? rawQ.trim().toLowerCase().slice(0, 32) : '';

      const players = await ctx.store.listPlayers();
      const currentWeek = getIsoWeekKey();
      const currentMonth = getMonthKey();

      // Weekly & Monthly boards automatically reset when the ISO week / month rolls over;
      // All-Time (lifetimeNetEarnings) never resets.
      const normalized = players.map((p) => ({
        ...p,
        weeklyEarnings: p.weekKey === currentWeek ? p.weeklyEarnings : 0,
        monthlyEarnings: p.monthKey === currentMonth ? p.monthlyEarnings : 0,
      }));

      const sorted = sortLeaderboardRecords(normalized, category);
      const ranked = sorted.map((record, i) => ({ ...record, rank: i + 1 }));

      const playerEntry = queryPlayerId
        ? ranked.find((e) => e.playerId === queryPlayerId) ?? null
        : null;

      let filtered = ranked;
      if (searchQ.length > 0) {
        filtered = ranked.filter(
          (e) =>
            e.displayName.toLowerCase().includes(searchQ) ||
            e.busName.toLowerCase().includes(searchQ)
        );
      }

      const nowMs = Date.now();
      const activeNow = ranked.filter(
        (e) => nowMs - e.lastUpdatedAt <= 120_000
      ).length;

      return jsonResponse({
        online: true,
        category,
        currentWeek,
        currentMonth,
        totalPlayers: ranked.length,
        activeNow,
        entries: filtered.slice(0, 50),
        playerRank: playerEntry ? playerEntry.rank : null,
        playerEntry,
        storageBackend: ctx.store.backendName,
      });
    } catch {
      return jsonResponse({ error: 'Unable to load leaderboard.' }, 500);
    }
  }

  if (pathname.startsWith('/api/profile/') && method === 'GET') {
    const rawId = decodeURIComponent(pathname.slice('/api/profile/'.length));
    const pid = sanitizePlayerId(rawId);
    if (!pid) {
      return jsonResponse({ error: 'Invalid player ID.' }, 400);
    }
    try {
      const record = await ctx.store.getPlayer(pid);
      if (!record) {
        return jsonResponse({ error: 'Player profile not found.' }, 404);
      }
      return jsonResponse({ ok: true, record });
    } catch {
      return jsonResponse({ error: 'Unable to load profile.' }, 500);
    }
  }

  if (pathname === '/api/profile' && method === 'POST') {
    if (!checkRateLimit(request, hitsMap)) {
      return jsonResponse(
        { ok: false, reason: 'Too many requests. Please wait a moment.' },
        429
      );
    }
    const parsed = await readJsonBody(request);
    if (!parsed.ok) {
      return jsonResponse({ ok: false, reason: parsed.reason }, parsed.status);
    }

    const body = parsed.data;
    const playerId = sanitizePlayerId(body.playerId);
    if (!playerId) {
      return jsonResponse({ ok: false, reason: 'Invalid playerId.' }, 400);
    }

    const displayName = sanitizeDisplayName(body.displayName);
    const busName = sanitizeBusName(body.busName);
    const avatarColor = sanitizeColor(body.avatarColor);
    const careerStage = (typeof body.careerStage === 'string'
      ? body.careerStage
      : 'naya_khalasi') as CareerStageId;
    const careerRankOrder = getCareerRankOrder(careerStage);
    const reputation =
      typeof body.reputation === 'number' && Number.isFinite(body.reputation)
        ? Math.max(0, Math.min(100, Math.round(body.reputation)))
        : 68;
    const lifetimeEarned =
      typeof body.lifetimeEarned === 'number' && Number.isFinite(body.lifetimeEarned)
        ? Math.max(0, Math.min(10_000_000, Math.round(body.lifetimeEarned)))
        : undefined;
    const passengersServed =
      typeof body.passengersServed === 'number' && Number.isFinite(body.passengersServed)
        ? Math.max(0, Math.min(100_000, Math.round(body.passengersServed)))
        : undefined;

    try {
      const existing = await ctx.store.getPlayer(playerId);
      const lockedDisplayName =
        existing &&
        existing.displayName &&
        existing.displayName !== 'Kathmandu Rider'
          ? existing.displayName
          : displayName;
      const lockedBusName =
        existing &&
        existing.busName &&
        existing.busName !== 'बा २ ख ४८२१ · हिमाल यातायात'
          ? existing.busName
          : busName;

      const plateMatch = lockedBusName.match(/^बा २ ख (\d{4})\b/);
      if (!existing && plateMatch && ctx.store.isPlateTaken) {
        const taken = await ctx.store.isPlateTaken(plateMatch[1], playerId);
        if (taken) {
          return jsonResponse(
            {
              ok: false,
              code: 'plate_taken',
              reason: `Bus plate बा २ ख ${plateMatch[1]} is already registered by another driver.`,
            },
            409
          );
        }
      }

      const updated = await ctx.store.upsertProfile({
        playerId,
        displayName: lockedDisplayName,
        busName: lockedBusName,
        avatarColor,
        careerStage,
        careerRankOrder,
        reputation,
        weekKey: getIsoWeekKey(),
        monthKey: getMonthKey(),
        lifetimeEarned,
        passengersServed,
      });
      return jsonResponse({ ok: true, record: updated });
    } catch {
      return jsonResponse({ ok: false, reason: 'Unable to save player profile.' }, 500);
    }
  }

  if (pathname === '/api/plate-check' && method === 'GET') {
    const rawPlate = url.searchParams.get('plate') ?? '';
    const plateDigits = rawPlate.replace(/\D/g, '').slice(0, 4);
    const excludeId = sanitizePlayerId(url.searchParams.get('playerId')) || '';
    if (plateDigits.length !== 4) {
      return jsonResponse({ ok: false, available: false, reason: 'Enter 4 digits.' }, 400);
    }
    if (!ctx.store.isPlateTaken) {
      return jsonResponse({ ok: true, available: true });
    }
    try {
      const taken = await ctx.store.isPlateTaken(plateDigits, excludeId);
      return jsonResponse({ ok: true, available: !taken });
    } catch {
      return jsonResponse({ ok: true, available: true });
    }
  }

  if (pathname === '/api/leaderboard/submit' && method === 'POST') {
    if (!checkRateLimit(request, hitsMap)) {
      return jsonResponse(
        { ok: false, reason: 'Too many submissions. Please wait a moment.' },
        429
      );
    }
    const parsed = await readJsonBody(request);
    if (!parsed.ok) {
      return jsonResponse({ ok: false, reason: parsed.reason }, parsed.status);
    }

    const verdict = validateJourneyReceipt(parsed.data);
    if (!verdict.valid || !verdict.sanitized) {
      return jsonResponse(
        { ok: false, reason: verdict.reason ?? 'Invalid journey receipt.' },
        400
      );
    }

    try {
      const result = await ctx.store.recordJourney(
        verdict.sanitized,
        getIsoWeekKey(),
        getMonthKey()
      );
      return jsonResponse({
        ok: true,
        duplicate: result.duplicate,
        record: result.record,
      });
    } catch {
      return jsonResponse({ ok: false, reason: 'Unable to record journey settlement.' }, 500);
    }
  }

  if (pathname === '/api/save' && method === 'GET') {
    const pid = sanitizePlayerId(url.searchParams.get('playerId'));
    if (!pid) {
      return jsonResponse({ ok: false, reason: 'Invalid player ID.' }, 400);
    }
    if (!ctx.store.getSave) {
      return jsonResponse({ ok: true, found: false, saveData: null });
    }
    try {
      const saved = await ctx.store.getSave(pid);
      if (!saved) {
        return jsonResponse({ ok: true, found: false, saveData: null });
      }
      return jsonResponse({
        ok: true,
        found: true,
        saveData: saved.saveData,
        updatedAt: saved.updatedAt,
      });
    } catch {
      return jsonResponse({ ok: false, reason: 'Unable to load cloud save.' }, 500);
    }
  }

  if (pathname === '/api/save' && method === 'POST') {
    if (!checkRateLimit(request, hitsMap)) {
      return jsonResponse(
        { ok: false, reason: 'Too many save requests. Please wait a moment.' },
        429
      );
    }
    const parsed = await readJsonBody(request);
    if (!parsed.ok) {
      return jsonResponse({ ok: false, reason: parsed.reason }, parsed.status);
    }
    const pid = sanitizePlayerId(parsed.data.playerId);
    const saveData = parsed.data.saveData;
    if (!pid || !saveData || typeof saveData !== 'object' || Array.isArray(saveData)) {
      return jsonResponse({ ok: false, reason: 'Invalid save payload.' }, 400);
    }
    if (!ctx.store.upsertSave) {
      return jsonResponse({ ok: true, saved: false });
    }
    try {
      const updatedAt = Date.now();
      await ctx.store.upsertSave(pid, saveData as Record<string, unknown>, updatedAt);
      return jsonResponse({ ok: true, saved: true, updatedAt });
    } catch {
      return jsonResponse({ ok: false, reason: 'Unable to persist cloud save.' }, 500);
    }
  }

  if (pathname === '/api/chat' && method === 'GET') {
    if (!ctx.store.listChatMessages) {
      return jsonResponse({ ok: true, messages: [] });
    }
    try {
      const messages = await ctx.store.listChatMessages(50);
      return jsonResponse({ ok: true, messages });
    } catch {
      return jsonResponse({ ok: false, reason: 'Unable to load community chat.' }, 500);
    }
  }

  if (pathname === '/api/chat' && method === 'POST') {
    if (!checkRateLimit(request, hitsMap)) {
      return jsonResponse(
        { ok: false, reason: 'Slow down a bit! Please wait a moment.' },
        429
      );
    }
    const parsed = await readJsonBody(request);
    if (!parsed.ok) {
      return jsonResponse({ ok: false, reason: parsed.reason }, parsed.status);
    }
    const pid = sanitizePlayerId(parsed.data.playerId) || 'anon';
    const displayName = sanitizeDisplayName(parsed.data.displayName) || 'Kathmandu Rider';
    const rawMsg = typeof parsed.data.message === 'string' ? parsed.data.message : '';
    const cleanMsg = rawMsg
      .replace(/<[^>]*>/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 240);

    if (cleanMsg.length < 1) {
      return jsonResponse({ ok: false, reason: 'Message cannot be empty.' }, 400);
    }
    if (!ctx.store.postChatMessage) {
      return jsonResponse({ ok: false, reason: 'Community chat unavailable.' }, 503);
    }
    try {
      const created = await ctx.store.postChatMessage(
        pid,
        displayName,
        cleanMsg,
        Date.now()
      );
      return jsonResponse({ ok: true, message: created });
    } catch {
      return jsonResponse({ ok: false, reason: 'Unable to post message.' }, 500);
    }
  }

  return jsonResponse({ error: 'API route not found.' }, 404);
}
