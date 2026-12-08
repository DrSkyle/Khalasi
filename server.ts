import express, { type Request, type Response } from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import { Pool } from 'pg';
import { createServer as createViteServer } from 'vite';
import {
  getCareerRankOrder,
  sanitizeBusName,
  sanitizeColor,
  sanitizeDisplayName,
  sanitizePlayerId,
  sortLeaderboardRecords,
  validateJourneyReceipt,
  type JourneyReceiptPayload,
  type LeaderboardCategory,
  type LeaderboardPlayerRecord,
} from './src/game/systems/leaderboardValidator';
import type { CareerStageId } from './src/game/types';

const PORT = Number(process.env.PORT ?? 3000);
const DATA_DIR = path.resolve(process.cwd(), '.data');
const STORE_PATH = path.resolve(DATA_DIR, 'leaderboard.json');

if (!STORE_PATH.startsWith(`${DATA_DIR}${path.sep}`)) {
  throw new Error('Invalid leaderboard store path configuration.');
}

interface PersistedLeaderboardFile {
  version: 1;
  players: Record<string, LeaderboardPlayerRecord>;
  processedJourneyIds: string[];
}

interface ProfileUpsertInput {
  playerId: string;
  displayName: string;
  busName: string;
  avatarColor: string;
  careerStage: CareerStageId;
  careerRankOrder: number;
  reputation: number;
  weekKey: string;
  monthKey: string;
}

interface LeaderboardStore {
  readonly backendName: 'local_file' | 'postgres';
  listPlayers(): Promise<LeaderboardPlayerRecord[]>;
  getPlayer(playerId: string): Promise<LeaderboardPlayerRecord | null>;
  upsertProfile(input: ProfileUpsertInput): Promise<LeaderboardPlayerRecord>;
  recordJourney(
    receipt: JourneyReceiptPayload,
    weekKey: string,
    monthKey: string
  ): Promise<{ duplicate: boolean; record: LeaderboardPlayerRecord | null }>;
}

class JsonFileLeaderboardStore implements LeaderboardStore {
  public readonly backendName = 'local_file' as const;
  private writeQueue: Promise<void> = Promise.resolve();

  private async load(): Promise<PersistedLeaderboardFile> {
    try {
      const raw = await fs.readFile(STORE_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedLeaderboardFile>;
      if (parsed && typeof parsed === 'object' && parsed.players && typeof parsed.players === 'object') {
        return {
          version: 1,
          players: parsed.players,
          processedJourneyIds: Array.isArray(parsed.processedJourneyIds)
            ? parsed.processedJourneyIds.slice(-4000)
            : [],
        };
      }
    } catch {
      // Fresh local store on first run
    }
    return { version: 1, players: {}, processedJourneyIds: [] };
  }

  private async save(data: PersistedLeaderboardFile): Promise<void> {
    const task = async () => {
      await fs.mkdir(DATA_DIR, { recursive: true });
      const tmpPath = `${STORE_PATH}.tmp`;
      await fs.writeFile(tmpPath, JSON.stringify(data, null, 2), 'utf8');
      await fs.rename(tmpPath, STORE_PATH);
    };
    this.writeQueue = this.writeQueue.then(task, task);
    return this.writeQueue;
  }

  public async listPlayers(): Promise<LeaderboardPlayerRecord[]> {
    const db = await this.load();
    return Object.values(db.players);
  }

  public async getPlayer(playerId: string): Promise<LeaderboardPlayerRecord | null> {
    const db = await this.load();
    return db.players[playerId] ?? null;
  }

  public async upsertProfile(input: ProfileUpsertInput): Promise<LeaderboardPlayerRecord> {
    const db = await this.load();
    const existing = db.players[input.playerId];
    const now = Date.now();
    const updated: LeaderboardPlayerRecord = existing
      ? {
          ...existing,
          displayName: input.displayName,
          busName: input.busName,
          avatarColor: input.avatarColor,
          careerStage:
            input.careerRankOrder >= existing.careerRankOrder
              ? input.careerStage
              : existing.careerStage,
          careerRankOrder: Math.max(existing.careerRankOrder, input.careerRankOrder),
          reputation: input.reputation,
          lastUpdatedAt: now,
        }
      : {
          playerId: input.playerId,
          displayName: input.displayName,
          busName: input.busName,
          avatarColor: input.avatarColor,
          careerStage: input.careerStage,
          careerRankOrder: input.careerRankOrder,
          lifetimeNetEarnings: 0,
          weeklyEarnings: 0,
          monthlyEarnings: 0,
          completedJourneys: 0,
          successfulJourneys: 0,
          reputation: input.reputation,
          lastUpdatedAt: now,
          weekKey: input.weekKey,
          monthKey: input.monthKey,
        };
    db.players[input.playerId] = updated;
    await this.save(db);
    return updated;
  }

  public async recordJourney(
    receipt: JourneyReceiptPayload,
    weekKey: string,
    monthKey: string
  ): Promise<{ duplicate: boolean; record: LeaderboardPlayerRecord | null }> {
    const db = await this.load();
    const existing = db.players[receipt.playerId];
    if (db.processedJourneyIds.includes(receipt.journeyId)) {
      return { duplicate: true, record: existing ?? null };
    }

    const earnedNet = Math.max(0, receipt.netEarnings);
    const prevWeekly = existing && existing.weekKey === weekKey ? existing.weeklyEarnings : 0;
    const prevMonthly = existing && existing.monthKey === monthKey ? existing.monthlyEarnings : 0;
    const rankOrder = getCareerRankOrder(receipt.careerStage);

    const updated: LeaderboardPlayerRecord = {
      playerId: receipt.playerId,
      displayName: receipt.displayName,
      busName: receipt.busName,
      avatarColor: receipt.avatarColor,
      careerStage:
        existing && existing.careerRankOrder > rankOrder
          ? existing.careerStage
          : receipt.careerStage,
      careerRankOrder: Math.max(existing?.careerRankOrder ?? 0, rankOrder),
      lifetimeNetEarnings: (existing?.lifetimeNetEarnings ?? 0) + earnedNet,
      weeklyEarnings: prevWeekly + earnedNet,
      monthlyEarnings: prevMonthly + earnedNet,
      completedJourneys: (existing?.completedJourneys ?? 0) + 1,
      successfulJourneys: (existing?.successfulJourneys ?? 0) + receipt.passengersServed,
      reputation: receipt.reputation,
      lastUpdatedAt: Date.now(),
      weekKey,
      monthKey,
    };

    db.players[receipt.playerId] = updated;
    db.processedJourneyIds.push(receipt.journeyId);
    if (db.processedJourneyIds.length > 4000) {
      db.processedJourneyIds = db.processedJourneyIds.slice(-4000);
    }
    await this.save(db);
    return { duplicate: false, record: updated };
  }
}

interface PgPlayerRow {
  player_id: string;
  display_name: string;
  bus_name: string;
  avatar_color: string;
  career_stage: string;
  career_rank_order: number;
  lifetime_net_earnings: number;
  weekly_earnings: number;
  monthly_earnings: number;
  completed_journeys: number;
  successful_journeys: number;
  reputation: number;
  last_updated_at: string | number;
  week_key: string;
  month_key: string;
}

function mapPgRow(row: PgPlayerRow): LeaderboardPlayerRecord {
  return {
    playerId: row.player_id,
    displayName: row.display_name,
    busName: row.bus_name,
    avatarColor: row.avatar_color,
    careerStage: row.career_stage as CareerStageId,
    careerRankOrder: Number(row.career_rank_order),
    lifetimeNetEarnings: Number(row.lifetime_net_earnings),
    weeklyEarnings: Number(row.weekly_earnings),
    monthlyEarnings: Number(row.monthly_earnings),
    completedJourneys: Number(row.completed_journeys),
    successfulJourneys: Number(row.successful_journeys),
    reputation: Number(row.reputation),
    lastUpdatedAt: Number(row.last_updated_at),
    weekKey: row.week_key,
    monthKey: row.month_key,
  };
}

function shouldUseSslForDatabaseUrl(
  connectionString: string
): boolean | { rejectUnauthorized: boolean } {
  try {
    const parsed = new URL(connectionString);
    const sslMode = (parsed.searchParams.get('sslmode') ?? '').toLowerCase();
    const socketHost = parsed.searchParams.get('host') ?? '';
    if (sslMode === 'disable' || socketHost.startsWith('/')) return false;
    if (
      sslMode === 'require' ||
      sslMode === 'verify-ca' ||
      sslMode === 'verify-full' ||
      sslMode === 'prefer'
    ) {
      return { rejectUnauthorized: false };
    }
    const host = parsed.hostname.toLowerCase();
    if (!host || host === 'localhost' || host === '127.0.0.1' || host === '::1') {
      return false;
    }
    return { rejectUnauthorized: false };
  } catch {
    return false;
  }
}

function stripSslModeParam(connectionString: string): string {
  try {
    const parsed = new URL(connectionString);
    parsed.searchParams.delete('sslmode');
    return parsed.toString();
  } catch {
    return connectionString;
  }
}

class PostgresLeaderboardStore implements LeaderboardStore {
  public readonly backendName = 'postgres' as const;
  private readonly pool: Pool;

  public constructor(
    connectionString: string,
    sslOverride?: boolean | { rejectUnauthorized: boolean }
  ) {
    const resolvedSsl =
      sslOverride !== undefined
        ? sslOverride
        : shouldUseSslForDatabaseUrl(connectionString);
    this.pool = new Pool({
      connectionString: stripSslModeParam(connectionString),
      max: 8,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 8_000,
      ssl: resolvedSsl,
    });
  }

  public async initialize(): Promise<void> {
    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS khalasi_leaderboard_players (
        player_id TEXT PRIMARY KEY,
        display_name TEXT NOT NULL,
        bus_name TEXT NOT NULL,
        avatar_color TEXT NOT NULL,
        career_stage TEXT NOT NULL,
        career_rank_order INTEGER NOT NULL DEFAULT 0,
        lifetime_net_earnings BIGINT NOT NULL DEFAULT 0,
        weekly_earnings BIGINT NOT NULL DEFAULT 0,
        monthly_earnings BIGINT NOT NULL DEFAULT 0,
        completed_journeys INTEGER NOT NULL DEFAULT 0,
        successful_journeys INTEGER NOT NULL DEFAULT 0,
        reputation INTEGER NOT NULL DEFAULT 68,
        last_updated_at BIGINT NOT NULL,
        week_key TEXT NOT NULL,
        month_key TEXT NOT NULL
      );
    `);
    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS khalasi_processed_journeys (
        journey_id TEXT PRIMARY KEY,
        player_id TEXT NOT NULL,
        processed_at BIGINT NOT NULL
      );
    `);
  }

  public async close(): Promise<void> {
    await this.pool.end().catch(() => {});
  }

  public async listPlayers(): Promise<LeaderboardPlayerRecord[]> {
    const res = await this.pool.query<PgPlayerRow>(
      `SELECT player_id, display_name, bus_name, avatar_color, career_stage,
              career_rank_order, lifetime_net_earnings, weekly_earnings, monthly_earnings,
              completed_journeys, successful_journeys, reputation, last_updated_at,
              week_key, month_key
       FROM khalasi_leaderboard_players
       LIMIT 500`
    );
    return res.rows.map(mapPgRow);
  }

  public async getPlayer(playerId: string): Promise<LeaderboardPlayerRecord | null> {
    const res = await this.pool.query<PgPlayerRow>(
      `SELECT player_id, display_name, bus_name, avatar_color, career_stage,
              career_rank_order, lifetime_net_earnings, weekly_earnings, monthly_earnings,
              completed_journeys, successful_journeys, reputation, last_updated_at,
              week_key, month_key
       FROM khalasi_leaderboard_players
       WHERE player_id = $1`,
      [playerId]
    );
    return res.rows[0] ? mapPgRow(res.rows[0]) : null;
  }

  public async upsertProfile(input: ProfileUpsertInput): Promise<LeaderboardPlayerRecord> {
    const now = Date.now();
    const res = await this.pool.query<PgPlayerRow>(
      `INSERT INTO khalasi_leaderboard_players (
         player_id, display_name, bus_name, avatar_color, career_stage,
         career_rank_order, lifetime_net_earnings, weekly_earnings, monthly_earnings,
         completed_journeys, successful_journeys, reputation, last_updated_at,
         week_key, month_key
       ) VALUES ($1, $2, $3, $4, $5, $6, 0, 0, 0, 0, 0, $7, $8, $9, $10)
       ON CONFLICT (player_id) DO UPDATE SET
         display_name = EXCLUDED.display_name,
         bus_name = EXCLUDED.bus_name,
         avatar_color = EXCLUDED.avatar_color,
         career_stage = CASE
           WHEN EXCLUDED.career_rank_order >= khalasi_leaderboard_players.career_rank_order
           THEN EXCLUDED.career_stage
           ELSE khalasi_leaderboard_players.career_stage
         END,
         career_rank_order = GREATEST(
           khalasi_leaderboard_players.career_rank_order,
           EXCLUDED.career_rank_order
         ),
         reputation = EXCLUDED.reputation,
         last_updated_at = EXCLUDED.last_updated_at
       RETURNING player_id, display_name, bus_name, avatar_color, career_stage,
                 career_rank_order, lifetime_net_earnings, weekly_earnings, monthly_earnings,
                 completed_journeys, successful_journeys, reputation, last_updated_at,
                 week_key, month_key`,
      [
        input.playerId,
        input.displayName,
        input.busName,
        input.avatarColor,
        input.careerStage,
        input.careerRankOrder,
        input.reputation,
        now,
        input.weekKey,
        input.monthKey,
      ]
    );
    return mapPgRow(res.rows[0]);
  }

  public async recordJourney(
    receipt: JourneyReceiptPayload,
    weekKey: string,
    monthKey: string
  ): Promise<{ duplicate: boolean; record: LeaderboardPlayerRecord | null }> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const now = Date.now();
      const inserted = await client.query(
        `INSERT INTO khalasi_processed_journeys (journey_id, player_id, processed_at)
         VALUES ($1, $2, $3)
         ON CONFLICT (journey_id) DO NOTHING
         RETURNING journey_id`,
        [receipt.journeyId, receipt.playerId, now]
      );

      if (inserted.rowCount === 0) {
        const existingRes = await client.query<PgPlayerRow>(
          `SELECT player_id, display_name, bus_name, avatar_color, career_stage,
                  career_rank_order, lifetime_net_earnings, weekly_earnings, monthly_earnings,
                  completed_journeys, successful_journeys, reputation, last_updated_at,
                  week_key, month_key
           FROM khalasi_leaderboard_players
           WHERE player_id = $1`,
          [receipt.playerId]
        );
        await client.query('COMMIT');
        return {
          duplicate: true,
          record: existingRes.rows[0] ? mapPgRow(existingRes.rows[0]) : null,
        };
      }

      const earnedNet = Math.max(0, receipt.netEarnings);
      const rankOrder = getCareerRankOrder(receipt.careerStage);

      const upsertRes = await client.query<PgPlayerRow>(
        `INSERT INTO khalasi_leaderboard_players (
           player_id, display_name, bus_name, avatar_color, career_stage,
           career_rank_order, lifetime_net_earnings, weekly_earnings, monthly_earnings,
           completed_journeys, successful_journeys, reputation, last_updated_at,
           week_key, month_key
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $7, $7, 1, $8, $9, $10, $11, $12)
         ON CONFLICT (player_id) DO UPDATE SET
           display_name = EXCLUDED.display_name,
           bus_name = EXCLUDED.bus_name,
           avatar_color = EXCLUDED.avatar_color,
           career_stage = CASE
             WHEN khalasi_leaderboard_players.career_rank_order > EXCLUDED.career_rank_order
             THEN khalasi_leaderboard_players.career_stage
             ELSE EXCLUDED.career_stage
           END,
           career_rank_order = GREATEST(
             khalasi_leaderboard_players.career_rank_order,
             EXCLUDED.career_rank_order
           ),
           lifetime_net_earnings = khalasi_leaderboard_players.lifetime_net_earnings + $7,
           weekly_earnings = CASE
             WHEN khalasi_leaderboard_players.week_key = $11
             THEN khalasi_leaderboard_players.weekly_earnings + $7
             ELSE $7
           END,
           monthly_earnings = CASE
             WHEN khalasi_leaderboard_players.month_key = $12
             THEN khalasi_leaderboard_players.monthly_earnings + $7
             ELSE $7
           END,
           completed_journeys = khalasi_leaderboard_players.completed_journeys + 1,
           successful_journeys = khalasi_leaderboard_players.successful_journeys + $8,
           reputation = EXCLUDED.reputation,
           last_updated_at = EXCLUDED.last_updated_at,
           week_key = $11,
           month_key = $12
         RETURNING player_id, display_name, bus_name, avatar_color, career_stage,
                   career_rank_order, lifetime_net_earnings, weekly_earnings, monthly_earnings,
                   completed_journeys, successful_journeys, reputation, last_updated_at,
                   week_key, month_key`,
        [
          receipt.playerId,
          receipt.displayName,
          receipt.busName,
          receipt.avatarColor,
          receipt.careerStage,
          rankOrder,
          earnedNet,
          receipt.passengersServed,
          receipt.reputation,
          now,
          weekKey,
          monthKey,
        ]
      );

      await client.query('COMMIT');
      return { duplicate: false, record: mapPgRow(upsertRes.rows[0]) };
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  }
}

type DatabaseStatus =
  | 'connected'
  | 'not_configured'
  | 'unsupported_scheme'
  | 'connection_failed';

function classifyPgError(err: unknown): string {
  const code =
    err && typeof err === 'object' && 'code' in err
      ? String((err as { code?: unknown }).code)
      : '';
  const msg = err instanceof Error ? err.message : '';
  if (code === '28P01' || code === '28000') return 'auth_failed';
  if (code === '3D000') return 'database_not_found';
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN') return 'host_not_found';
  if (code === 'ENETUNREACH' || code === 'EHOSTUNREACH') return 'network_unreachable';
  if (code === 'ECONNREFUSED') return 'connection_refused';
  if (code === 'ETIMEDOUT' || /timeout/i.test(msg)) return 'timeout';
  if (/ssl|tls|cert|pg_hba/i.test(msg)) return 'ssl_error';
  return code || 'unknown_error';
}

async function resolveLeaderboardStore(): Promise<{
  store: LeaderboardStore;
  databaseStatus: DatabaseStatus;
  databaseReason?: string;
}> {
  const raw = process.env.DATABASE_URL?.trim();
  const dbUrl = raw ? raw.replace(/^['"]|['"]$/g, '').trim() : '';
  if (!dbUrl) {
    return { store: new JsonFileLeaderboardStore(), databaseStatus: 'not_configured' };
  }
  if (!/^postgres(ql)?:\/\//i.test(dbUrl)) {
    return { store: new JsonFileLeaderboardStore(), databaseStatus: 'unsupported_scheme' };
  }

  const initialSsl = shouldUseSslForDatabaseUrl(dbUrl);
  const attempts: Array<boolean | { rejectUnauthorized: boolean }> = initialSsl
    ? [initialSsl, false]
    : [false, { rejectUnauthorized: false }];

  let lastReason = 'unknown_error';
  for (const sslOption of attempts) {
    const pgStore = new PostgresLeaderboardStore(dbUrl, sslOption);
    try {
      await pgStore.initialize();
      console.log('KHALASI leaderboard connected to PostgreSQL database.');
      return { store: pgStore, databaseStatus: 'connected' };
    } catch (err) {
      lastReason = classifyPgError(err);
      await pgStore.close();
      if (lastReason === 'ssl_error') {
        continue;
      }
      console.warn(`PostgreSQL unavailable (reason=${lastReason}); falling back to local JSON leaderboard store.`);
      return {
        store: new JsonFileLeaderboardStore(),
        databaseStatus: 'connection_failed',
        databaseReason: lastReason,
      };
    }
  }

  console.warn(`PostgreSQL unavailable (reason=${lastReason}); falling back to local JSON leaderboard store.`);
  return {
    store: new JsonFileLeaderboardStore(),
    databaseStatus: 'connection_failed',
    databaseReason: lastReason,
  };
}

// Sliding-window rate limiter for write endpoints
const writeHits = new Map<string, number[]>();
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_WRITES = 45;

function checkRateLimit(req: Request): boolean {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const prev = (writeHits.get(ip) ?? []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (prev.length >= RATE_MAX_WRITES) {
    writeHits.set(ip, prev);
    return false;
  }
  prev.push(now);
  writeHits.set(ip, prev);
  return true;
}

const VALID_CATEGORIES = new Set<LeaderboardCategory>([
  'lifetime_net_earnings',
  'weekly_earnings',
  'monthly_earnings',
  'completed_journeys',
  'reputation',
  'successful_journeys',
  'career_stage',
]);

function parseCategory(raw: unknown): LeaderboardCategory {
  if (typeof raw === 'string' && VALID_CATEGORIES.has(raw as LeaderboardCategory)) {
    return raw as LeaderboardCategory;
  }
  return 'lifetime_net_earnings';
}

function getIsoWeekKey(date = new Date()): string {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

function getMonthKey(date = new Date()): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

export async function createApp() {
  const { store, databaseStatus, databaseReason } = await resolveLeaderboardStore();
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '16kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      service: 'khalasi-leaderboard-api',
      storageBackend: store.backendName,
      externalDatabaseConfigured: Boolean(process.env.DATABASE_URL?.trim()),
      databaseStatus,
      ...(databaseReason ? { databaseReason } : {}),
    });
  });

  app.get('/api/leaderboard', async (req: Request, res: Response) => {
    try {
      const category = parseCategory(req.query.category);
      const queryPlayerId = sanitizePlayerId(req.query.playerId);
      const searchQ =
        typeof req.query.q === 'string'
          ? req.query.q.trim().toLowerCase().slice(0, 32)
          : '';

      const players = await store.listPlayers();
      const sorted = sortLeaderboardRecords(players, category);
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

      res.json({
        online: true,
        category,
        totalPlayers: ranked.length,
        entries: filtered.slice(0, 50),
        playerRank: playerEntry ? playerEntry.rank : null,
        playerEntry,
        storageBackend: store.backendName,
      });
    } catch {
      res.status(500).json({ error: 'Unable to load leaderboard.' });
    }
  });

  app.get('/api/profile/:playerId', async (req: Request, res: Response) => {
    const pid = sanitizePlayerId(req.params.playerId);
    if (!pid) {
      res.status(400).json({ error: 'Invalid player ID.' });
      return;
    }
    try {
      const record = await store.getPlayer(pid);
      if (!record) {
        res.status(404).json({ error: 'Player profile not found.' });
        return;
      }
      res.json({ ok: true, record });
    } catch {
      res.status(500).json({ error: 'Unable to load profile.' });
    }
  });

  app.post('/api/profile', async (req: Request, res: Response) => {
    if (!checkRateLimit(req)) {
      res.status(429).json({ ok: false, reason: 'Too many requests. Please wait a moment.' });
      return;
    }
    const body = req.body as Record<string, unknown>;
    const playerId = sanitizePlayerId(body?.playerId);
    if (!playerId) {
      res.status(400).json({ ok: false, reason: 'Invalid playerId.' });
      return;
    }
    const displayName = sanitizeDisplayName(body?.displayName);
    const busName = sanitizeBusName(body?.busName);
    const avatarColor = sanitizeColor(body?.avatarColor);
    const careerStage = (typeof body?.careerStage === 'string'
      ? body.careerStage
      : 'naya_khalasi') as CareerStageId;
    const careerRankOrder = getCareerRankOrder(careerStage);
    const reputation =
      typeof body?.reputation === 'number' && Number.isFinite(body.reputation)
        ? Math.max(0, Math.min(100, Math.round(body.reputation)))
        : 68;

    try {
      const updated = await store.upsertProfile({
        playerId,
        displayName,
        busName,
        avatarColor,
        careerStage,
        careerRankOrder,
        reputation,
        weekKey: getIsoWeekKey(),
        monthKey: getMonthKey(),
      });
      res.json({ ok: true, record: updated });
    } catch {
      res.status(500).json({ ok: false, reason: 'Unable to save player profile.' });
    }
  });

  app.post('/api/leaderboard/submit', async (req: Request, res: Response) => {
    if (!checkRateLimit(req)) {
      res.status(429).json({ ok: false, reason: 'Too many submissions. Please wait a moment.' });
      return;
    }

    const verdict = validateJourneyReceipt(req.body);
    if (!verdict.valid || !verdict.sanitized) {
      res.status(400).json({ ok: false, reason: verdict.reason ?? 'Invalid journey receipt.' });
      return;
    }

    const receipt = verdict.sanitized;

    try {
      const result = await store.recordJourney(receipt, getIsoWeekKey(), getMonthKey());
      res.json({
        ok: true,
        duplicate: result.duplicate,
        record: result.record,
      });
    } catch {
      res.status(500).json({ ok: false, reason: 'Unable to record journey settlement.' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });

    // When HMR/WS is disabled in middleware mode, Vite 8 still injects /@vite/client
    // which attempts to open a closed WebSocket and throws an unhandled rejection.
    // Serve a clean no-socket ESM client preserving CSS style injection and HMR stubs.
    app.get('/@vite/client', (_req: Request, res: Response) => {
      res.type('application/javascript; charset=utf-8').send(`
const sheetsMap = new Map();
const linkSheetsMap = new Map();
if (typeof document !== 'undefined') {
  document.querySelectorAll('style[data-vite-dev-id]').forEach((el) => {
    sheetsMap.set(el.getAttribute('data-vite-dev-id'), el);
  });
  document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id]').forEach((el) => {
    linkSheetsMap.set(el.getAttribute('data-vite-dev-id'), el);
  });
}
export function updateStyle(id, content) {
  if (typeof document === 'undefined' || linkSheetsMap.has(id)) return;
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  if (typeof document === 'undefined') return;
  if (linkSheetsMap.has(id)) {
    document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id="' + CSS.escape(id) + '"]').forEach((el) => el.remove());
    linkSheetsMap.delete(id);
  }
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (!url || (url[0] !== '.' && url[0] !== '/')) return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, 'http://vite.dev');
  return pathname + '?' + queryToInject + (search ? '&' + search.slice(1) : '') + (hash || '');
}
export class ErrorOverlay {}
`);
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  return app;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve('server.ts')) {
  createApp()
    .then((app) => {
      app.listen(PORT, '0.0.0.0', () => {
        console.log(`KHALASI server listening on http://0.0.0.0:${PORT}`);
      });
    })
    .catch((err) => {
      console.error('Failed to start KHALASI server:', err);
      process.exit(1);
    });
}
