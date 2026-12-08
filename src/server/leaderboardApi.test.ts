import assert from 'node:assert/strict';
import test from 'node:test';
import worker from '../../worker/index';
import { isViewportPortrait } from '../components/LandscapeGuard';
import {
  getCareerRankOrder,
  type JourneyReceiptPayload,
  type LeaderboardPlayerRecord,
} from '../game/systems/leaderboardValidator';
import { handleLeaderboardApiRequest } from './leaderboardApi';
import {
  SupabaseLeaderboardStore,
  type LeaderboardStore,
  type ProfileUpsertInput,
} from './leaderboardStore';

class InMemoryLeaderboardStore implements LeaderboardStore {
  public readonly backendName = 'supabase' as const;
  private players = new Map<string, LeaderboardPlayerRecord>();
  private processedJourneys = new Set<string>();

  public async listPlayers(): Promise<LeaderboardPlayerRecord[]> {
    return [...this.players.values()];
  }

  public async getPlayer(playerId: string): Promise<LeaderboardPlayerRecord | null> {
    return this.players.get(playerId) ?? null;
  }

  public async upsertProfile(input: ProfileUpsertInput): Promise<LeaderboardPlayerRecord> {
    const existing = this.players.get(input.playerId);
    const record: LeaderboardPlayerRecord = existing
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
          lastUpdatedAt: Date.now(),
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
          lastUpdatedAt: Date.now(),
          weekKey: input.weekKey,
          monthKey: input.monthKey,
        };
    this.players.set(input.playerId, record);
    return record;
  }

  public async recordJourney(
    receipt: JourneyReceiptPayload,
    weekKey: string,
    monthKey: string
  ): Promise<{ duplicate: boolean; record: LeaderboardPlayerRecord | null }> {
    const existing = this.players.get(receipt.playerId) ?? null;
    if (this.processedJourneys.has(receipt.journeyId)) {
      return { duplicate: true, record: existing };
    }
    this.processedJourneys.add(receipt.journeyId);
    const earned = Math.max(0, receipt.netEarnings);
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
      lifetimeNetEarnings: (existing?.lifetimeNetEarnings ?? 0) + earned,
      weeklyEarnings:
        (existing && existing.weekKey === weekKey ? existing.weeklyEarnings : 0) + earned,
      monthlyEarnings:
        (existing && existing.monthKey === monthKey ? existing.monthlyEarnings : 0) + earned,
      completedJourneys: (existing?.completedJourneys ?? 0) + 1,
      successfulJourneys: (existing?.successfulJourneys ?? 0) + receipt.passengersServed,
      reputation: receipt.reputation,
      lastUpdatedAt: Date.now(),
      weekKey,
      monthKey,
    };
    this.players.set(receipt.playerId, updated);
    return { duplicate: false, record: updated };
  }
}

test('isViewportPortrait detects portrait vs landscape accurately', () => {
  assert.equal(isViewportPortrait(390, 844), true);
  assert.equal(isViewportPortrait(768, 1024), true);
  assert.equal(isViewportPortrait(844, 390), false);
  assert.equal(isViewportPortrait(1280, 720), false);
  assert.equal(isViewportPortrait(800, 800), false);
});

test('handleLeaderboardApiRequest handles health, profile upsert, verified journey submit, idempotency, and leaderboard query', async () => {
  const store = new InMemoryLeaderboardStore();
  const ctx = {
    store,
    externalDatabaseConfigured: true,
    databaseStatus: 'connected' as const,
    rateLimitHits: new Map<string, number[]>(),
  };

  // 1. Health endpoint
  const healthRes = await handleLeaderboardApiRequest(
    new Request('https://khalasi.example/api/health'),
    ctx
  );
  assert.equal(healthRes.status, 200);
  const healthJson = (await healthRes.json()) as {
    ok: boolean;
    storageBackend: string;
    databaseStatus: string;
  };
  assert.equal(healthJson.ok, true);
  assert.equal(healthJson.storageBackend, 'supabase');
  assert.equal(healthJson.databaseStatus, 'connected');

  // 2. Profile upsert
  const profileRes = await handleLeaderboardApiRequest(
    new Request('https://khalasi.example/api/profile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        playerId: 'plr_khalasi_01',
        displayName: 'Sujan',
        busName: 'हिमाल यातायात',
        avatarColor: '#2f6f6d',
        careerStage: 'anubhavi_khalasi',
        reputation: 88,
      }),
    }),
    ctx
  );
  assert.equal(profileRes.status, 200);

  // 3. Submit genuine journey receipt
  const receipt = {
    journeyId: 'jrn_khalasi_01_1',
    playerId: 'plr_khalasi_01',
    displayName: 'Sujan',
    busName: 'हिमाल यातायात',
    avatarColor: '#2f6f6d',
    careerStage: 'anubhavi_khalasi',
    durationSec: 210,
    faresEarned: 520,
    bonusEarned: 180,
    fuelExpense: 60,
    maintenanceExpense: 20,
    khalasiWageExpense: 0,
    netEarnings: 620,
    passengersServed: 16,
    reputation: 90,
    completedAtMs: Date.now(),
  };

  const submitRes = await handleLeaderboardApiRequest(
    new Request('https://khalasi.example/api/leaderboard/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(receipt),
    }),
    ctx
  );
  assert.equal(submitRes.status, 200);
  const submitJson = (await submitRes.json()) as {
    ok: boolean;
    duplicate: boolean;
    record: LeaderboardPlayerRecord;
  };
  assert.equal(submitJson.ok, true);
  assert.equal(submitJson.duplicate, false);
  assert.equal(submitJson.record.lifetimeNetEarnings, 620);

  // 4. Duplicate journey submission is idempotent
  const dupRes = await handleLeaderboardApiRequest(
    new Request('https://khalasi.example/api/leaderboard/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(receipt),
    }),
    ctx
  );
  const dupJson = (await dupRes.json()) as { duplicate: boolean; record: LeaderboardPlayerRecord };
  assert.equal(dupJson.duplicate, true);
  assert.equal(dupJson.record.lifetimeNetEarnings, 620);

  // 5. Tampered journey receipt rejected with 400
  const badRes = await handleLeaderboardApiRequest(
    new Request('https://khalasi.example/api/leaderboard/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...receipt, journeyId: 'jrn_khalasi_01_2', netEarnings: 99999 }),
    }),
    ctx
  );
  assert.equal(badRes.status, 400);

  // 6. Leaderboard query returns ranked entry
  const boardRes = await handleLeaderboardApiRequest(
    new Request(
      'https://khalasi.example/api/leaderboard?category=lifetime_net_earnings&playerId=plr_khalasi_01'
    ),
    ctx
  );
  assert.equal(boardRes.status, 200);
  const boardJson = (await boardRes.json()) as {
    online: boolean;
    totalPlayers: number;
    playerRank: number | null;
    storageBackend: string;
  };
  assert.equal(boardJson.online, true);
  assert.equal(boardJson.totalPlayers, 1);
  assert.equal(boardJson.playerRank, 1);
  assert.equal(boardJson.storageBackend, 'supabase');
});

test('SupabaseLeaderboardStore calls PostgREST tables & RPC functions with service role auth', async () => {
  const calls: Array<{ url: string; method: string; headers: Record<string, string>; body?: string }> = [];

  const mockFetch: typeof fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    calls.push({
      url,
      method: init?.method ?? 'GET',
      headers: (init?.headers as Record<string, string>) ?? {},
      body: typeof init?.body === 'string' ? init.body : undefined,
    });

    if (url.includes('/rest/v1/rpc/record_khalasi_journey')) {
      return new Response(
        JSON.stringify({
          duplicate: false,
          record: {
            player_id: 'plr_test_99',
            display_name: 'Asha',
            bus_name: 'सगरमाथा यातायात',
            avatar_color: '#c45b3b',
            career_stage: 'naya_khalasi',
            career_rank_order: 0,
            lifetime_net_earnings: 450,
            weekly_earnings: 450,
            monthly_earnings: 450,
            completed_journeys: 1,
            successful_journeys: 11,
            reputation: 79,
            last_updated_at: 1700000000000,
            week_key: '2026-W50',
            month_key: '2026-12',
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    return new Response(JSON.stringify([]), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  const store = new SupabaseLeaderboardStore({
    url: 'https://demo-project.supabase.co/',
    serviceRoleKey: 'sb_secret_test_key',
    fetchFn: mockFetch,
  });

  const health = await store.verifyConnection();
  assert.equal(health.ok, true);
  assert.equal(calls[0].headers.apikey, 'sb_secret_test_key');
  assert.equal(calls[0].headers.Authorization, 'Bearer sb_secret_test_key');

  const res = await store.recordJourney(
    {
      journeyId: 'jrn_test_99_1',
      playerId: 'plr_test_99',
      displayName: 'Asha',
      busName: 'सगरमाथा यातायात',
      avatarColor: '#c45b3b',
      careerStage: 'naya_khalasi',
      durationSec: 190,
      faresEarned: 400,
      bonusEarned: 100,
      fuelExpense: 50,
      maintenanceExpense: 0,
      khalasiWageExpense: 0,
      netEarnings: 450,
      passengersServed: 11,
      reputation: 79,
      completedAtMs: Date.now(),
    },
    '2026-W50',
    '2026-12'
  );

  assert.equal(res.duplicate, false);
  assert.equal(res.record?.playerId, 'plr_test_99');
  assert.equal(res.record?.lifetimeNetEarnings, 450);
  assert.ok(calls[1].url.endsWith('/rest/v1/rpc/record_khalasi_journey'));
});

test('Cloudflare worker routes static paths to ASSETS and reports unconfigured Supabase cleanly', async () => {
  let assetFetched = false;
  const mockAssets = {
    fetch: async () => {
      assetFetched = true;
      return new Response('<html>Khalasi</html>', { status: 200 });
    },
  };

  const pageRes = await worker.fetch(new Request('https://khalasi.workers.dev/'), {
    ASSETS: mockAssets,
  });
  assert.equal(pageRes.status, 200);
  assert.equal(assetFetched, true);

  const apiHealth = await worker.fetch(new Request('https://khalasi.workers.dev/api/health'), {
    ASSETS: mockAssets,
  });
  assert.equal(apiHealth.status, 200);
  const body = (await apiHealth.json()) as { databaseStatus: string; externalDatabaseConfigured: boolean };
  assert.equal(body.externalDatabaseConfigured, false);
  assert.equal(body.databaseStatus, 'not_configured');
});
