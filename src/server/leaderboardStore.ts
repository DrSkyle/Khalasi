import {
  getCareerRankOrder,
  type JourneyReceiptPayload,
  type LeaderboardCategory,
  type LeaderboardPlayerRecord,
} from '../game/systems/leaderboardValidator';
import type { CareerStageId } from '../game/types';

export type LeaderboardBackendName = 'local_file' | 'postgres' | 'supabase';

export type DatabaseStatus =
  | 'connected'
  | 'not_configured'
  | 'unsupported_scheme'
  | 'connection_failed';

export interface ProfileUpsertInput {
  playerId: string;
  displayName: string;
  busName: string;
  avatarColor: string;
  careerStage: CareerStageId;
  careerRankOrder: number;
  reputation: number;
  weekKey: string;
  monthKey: string;
  lifetimeEarned?: number;
  passengersServed?: number;
}

export interface LeaderboardStore {
  readonly backendName: LeaderboardBackendName;
  listPlayers(): Promise<LeaderboardPlayerRecord[]>;
  getPlayer(playerId: string): Promise<LeaderboardPlayerRecord | null>;
  upsertProfile(input: ProfileUpsertInput): Promise<LeaderboardPlayerRecord>;
  recordJourney(
    receipt: JourneyReceiptPayload,
    weekKey: string,
    monthKey: string
  ): Promise<{ duplicate: boolean; record: LeaderboardPlayerRecord | null }>;
  getSave?(
    playerId: string
  ): Promise<{ saveData: Record<string, unknown>; updatedAt: number } | null>;
  upsertSave?(
    playerId: string,
    saveData: Record<string, unknown>,
    updatedAt: number
  ): Promise<void>;
  listChatMessages?(
    limit?: number
  ): Promise<
    Array<{
      id: number;
      playerId: string;
      displayName: string;
      message: string;
      createdAt: number;
    }>
  >;
  postChatMessage?(
    playerId: string,
    displayName: string,
    message: string,
    createdAt: number
  ): Promise<{
    id: number;
    playerId: string;
    displayName: string;
    message: string;
    createdAt: number;
  }>;
  isPlateTaken?(plateDigits: string, excludePlayerId: string): Promise<boolean>;
}

export interface DbPlayerRow {
  player_id: string;
  display_name: string;
  bus_name: string;
  avatar_color: string;
  career_stage: string;
  career_rank_order: number | string;
  lifetime_net_earnings: number | string;
  weekly_earnings: number | string;
  monthly_earnings: number | string;
  completed_journeys: number | string;
  successful_journeys: number | string;
  reputation: number | string;
  last_updated_at: number | string;
  week_key: string;
  month_key: string;
}

export function mapDbPlayerRow(row: DbPlayerRow): LeaderboardPlayerRecord {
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

export const VALID_CATEGORIES = new Set<LeaderboardCategory>([
  'lifetime_net_earnings',
  'weekly_earnings',
  'monthly_earnings',
  'completed_journeys',
  'reputation',
  'successful_journeys',
  'career_stage',
]);

export function parseCategory(raw: unknown): LeaderboardCategory {
  if (typeof raw === 'string' && VALID_CATEGORIES.has(raw as LeaderboardCategory)) {
    return raw as LeaderboardCategory;
  }
  return 'lifetime_net_earnings';
}

export function getIsoWeekKey(date = new Date()): string {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function getMonthKey(date = new Date()): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

export interface SupabaseStoreOptions {
  url: string;
  serviceRoleKey: string;
  fetchFn?: typeof fetch;
}

const PLAYER_SELECT_COLUMNS = [
  'player_id',
  'display_name',
  'bus_name',
  'avatar_color',
  'career_stage',
  'career_rank_order',
  'lifetime_net_earnings',
  'weekly_earnings',
  'monthly_earnings',
  'completed_journeys',
  'successful_journeys',
  'reputation',
  'last_updated_at',
  'week_key',
  'month_key',
].join(',');

/**
 * Edge-compatible Supabase REST + RPC leaderboard store.
 * Uses pure Web Standard fetch() so it runs identically in Cloudflare Workers,
 * Node.js, and Bun without requiring TCP PostgreSQL sockets.
 */
export class SupabaseLeaderboardStore implements LeaderboardStore {
  public readonly backendName = 'supabase' as const;
  private readonly baseUrl: string;
  private readonly serviceRoleKey: string;
  private readonly fetchFn: typeof fetch;

  public constructor(options: SupabaseStoreOptions) {
    this.baseUrl = options.url.trim().replace(/\/+$/, '');
    this.serviceRoleKey = options.serviceRoleKey.trim();
    this.fetchFn = options.fetchFn ?? ((input, init) => fetch(input, init));
  }

  private headers(extra?: Record<string, string>): Record<string, string> {
    return {
      apikey: this.serviceRoleKey,
      Authorization: `Bearer ${this.serviceRoleKey}`,
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...extra,
    };
  }

  private async requestJson<T>(pathWithQuery: string, init?: RequestInit): Promise<T> {
    const res = await this.fetchFn(`${this.baseUrl}${pathWithQuery}`, {
      ...init,
      headers: this.headers(init?.headers as Record<string, string> | undefined),
    });

    if (!res.ok) {
      const text = await res.text().catch(() => '');
      const err = new Error(`Supabase HTTP ${res.status}: ${text.slice(0, 240)}`);
      (err as Error & { status?: number; body?: string }).status = res.status;
      (err as Error & { status?: number; body?: string }).body = text;
      throw err;
    }

    return (await res.json()) as T;
  }

  public async verifyConnection(): Promise<{ ok: boolean; reason?: string }> {
    try {
      await this.requestJson<Array<{ player_id: string }>>(
        '/rest/v1/khalasi_leaderboard_players?select=player_id&limit=1',
        { method: 'GET' }
      );
      return { ok: true };
    } catch (err) {
      const status =
        err && typeof err === 'object' && 'status' in err
          ? Number((err as { status?: number }).status)
          : 0;
      const body =
        err && typeof err === 'object' && 'body' in err
          ? String((err as { body?: string }).body)
          : '';
      if (status === 401 || status === 403) return { ok: false, reason: 'auth_failed' };
      if (status === 404 || /42P01|PGRST205|does not exist/i.test(body)) {
        return { ok: false, reason: 'schema_missing' };
      }
      if (status >= 500) return { ok: false, reason: `supabase_http_${status}` };
      return { ok: false, reason: 'network_error' };
    }
  }

  public async listPlayers(): Promise<LeaderboardPlayerRecord[]> {
    const rows = await this.requestJson<DbPlayerRow[]>(
      `/rest/v1/khalasi_leaderboard_players?select=${PLAYER_SELECT_COLUMNS}&limit=500`,
      { method: 'GET' }
    );
    return Array.isArray(rows) ? rows.map(mapDbPlayerRow) : [];
  }

  public async getPlayer(playerId: string): Promise<LeaderboardPlayerRecord | null> {
    const rows = await this.requestJson<DbPlayerRow[]>(
      `/rest/v1/khalasi_leaderboard_players?select=${PLAYER_SELECT_COLUMNS}&player_id=eq.${encodeURIComponent(playerId)}&limit=1`,
      { method: 'GET' }
    );
    return Array.isArray(rows) && rows[0] ? mapDbPlayerRow(rows[0]) : null;
  }

  public async upsertProfile(input: ProfileUpsertInput): Promise<LeaderboardPlayerRecord> {
    const now = Date.now();
    const rows = await this.requestJson<DbPlayerRow[] | DbPlayerRow>(
      '/rest/v1/rpc/upsert_khalasi_profile',
      {
        method: 'POST',
        body: JSON.stringify({
          p_player_id: input.playerId,
          p_display_name: input.displayName,
          p_bus_name: input.busName,
          p_avatar_color: input.avatarColor,
          p_career_stage: input.careerStage,
          p_career_rank_order: input.careerRankOrder,
          p_reputation: input.reputation,
          p_last_updated_at: now,
          p_week_key: input.weekKey,
          p_month_key: input.monthKey,
          p_lifetime_earned:
            typeof input.lifetimeEarned === 'number' ? input.lifetimeEarned : null,
          p_passengers_served:
            typeof input.passengersServed === 'number' ? input.passengersServed : null,
        }),
      }
    );

    const row = Array.isArray(rows) ? rows[0] : rows;
    if (!row) {
      throw new Error('Supabase upsert_khalasi_profile returned no row.');
    }
    return mapDbPlayerRow(row);
  }

  public async recordJourney(
    receipt: JourneyReceiptPayload,
    weekKey: string,
    monthKey: string
  ): Promise<{ duplicate: boolean; record: LeaderboardPlayerRecord | null }> {
    const now = Date.now();
    const earnedNet = Math.max(0, receipt.netEarnings);
    const rankOrder = getCareerRankOrder(receipt.careerStage);

    const result = await this.requestJson<{
      duplicate?: boolean;
      record?: DbPlayerRow | null;
    }>('/rest/v1/rpc/record_khalasi_journey', {
      method: 'POST',
      body: JSON.stringify({
        p_journey_id: receipt.journeyId,
        p_player_id: receipt.playerId,
        p_display_name: receipt.displayName,
        p_bus_name: receipt.busName,
        p_avatar_color: receipt.avatarColor,
        p_career_stage: receipt.careerStage,
        p_career_rank_order: rankOrder,
        p_earned_net: earnedNet,
        p_passengers_served: receipt.passengersServed,
        p_reputation: receipt.reputation,
        p_now: now,
        p_week_key: weekKey,
        p_month_key: monthKey,
      }),
    });

    return {
      duplicate: Boolean(result?.duplicate),
      record: result?.record ? mapDbPlayerRow(result.record) : null,
    };
  }

  public async getSave(
    playerId: string
  ): Promise<{ saveData: Record<string, unknown>; updatedAt: number } | null> {
    const rows = await this.requestJson<
      Array<{ player_id: string; save_data: Record<string, unknown>; updated_at: number | string }>
    >(
      `/rest/v1/khalasi_player_saves?select=player_id,save_data,updated_at&player_id=eq.${encodeURIComponent(playerId)}&limit=1`,
      { method: 'GET' }
    );
    const row = Array.isArray(rows) ? rows[0] : null;
    if (!row || !row.save_data || typeof row.save_data !== 'object') return null;
    return {
      saveData: row.save_data,
      updatedAt: Number(row.updated_at) || 0,
    };
  }

  public async upsertSave(
    playerId: string,
    saveData: Record<string, unknown>,
    updatedAt: number
  ): Promise<void> {
    await this.requestJson<unknown>(
      '/rest/v1/khalasi_player_saves?on_conflict=player_id',
      {
        method: 'POST',
        headers: {
          Prefer: 'resolution=merge-duplicates,return=minimal',
        },
        body: JSON.stringify({
          player_id: playerId,
          save_data: saveData,
          updated_at: updatedAt,
        }),
      }
    );
  }

  public async listChatMessages(limit = 50): Promise<
    Array<{
      id: number;
      playerId: string;
      displayName: string;
      message: string;
      createdAt: number;
    }>
  > {
    const safeLimit = Math.max(1, Math.min(100, limit));
    const rows = await this.requestJson<
      Array<{
        id: number | string;
        player_id: string;
        display_name: string;
        message: string;
        created_at: number | string;
      }>
    >(
      `/rest/v1/khalasi_community_messages?select=id,player_id,display_name,message,created_at&order=created_at.desc&limit=${safeLimit}`,
      { method: 'GET' }
    );
    if (!Array.isArray(rows)) return [];
    return rows
      .map((r) => ({
        id: Number(r.id),
        playerId: r.player_id,
        displayName: r.display_name,
        message: r.message,
        createdAt: Number(r.created_at),
      }))
      .reverse();
  }

  public async postChatMessage(
    playerId: string,
    displayName: string,
    message: string,
    createdAt: number
  ): Promise<{
    id: number;
    playerId: string;
    displayName: string;
    message: string;
    createdAt: number;
  }> {
    const rows = await this.requestJson<
      Array<{
        id: number | string;
        player_id: string;
        display_name: string;
        message: string;
        created_at: number | string;
      }>
    >('/rest/v1/khalasi_community_messages', {
      method: 'POST',
      headers: {
        Prefer: 'return=representation',
      },
      body: JSON.stringify({
        player_id: playerId,
        display_name: displayName,
        message,
        created_at: createdAt,
      }),
    });
    const r = Array.isArray(rows) ? rows[0] : null;
    return {
      id: r ? Number(r.id) : Date.now(),
      playerId,
      displayName,
      message,
      createdAt,
    };
  }

  public async isPlateTaken(
    plateDigits: string,
    excludePlayerId: string
  ): Promise<boolean> {
    const clean = plateDigits.replace(/\D/g, '').slice(0, 4);
    if (clean.length !== 4) return false;
    const prefix = `बा २ ख ${clean}`;
    const rows = await this.requestJson<Array<{ player_id: string }>>(
      `/rest/v1/khalasi_leaderboard_players?select=player_id&bus_name=like.${encodeURIComponent(`${prefix}*`)}&player_id=neq.${encodeURIComponent(excludePlayerId)}&limit=1`,
      { method: 'GET' }
    );
    return Array.isArray(rows) && rows.length > 0;
  }
}
