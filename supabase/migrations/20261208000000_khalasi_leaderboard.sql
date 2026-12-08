-- Microbus Khalasi — Supabase PostgreSQL Schema & Atomic Leaderboard RPCs
-- Run via `supabase db push` or in the Supabase SQL Editor.

CREATE TABLE IF NOT EXISTS public.khalasi_leaderboard_players (
  player_id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  bus_name TEXT NOT NULL,
  avatar_color TEXT NOT NULL,
  career_stage TEXT NOT NULL,
  career_rank_order INTEGER NOT NULL DEFAULT 0 CHECK (career_rank_order >= 0),
  lifetime_net_earnings BIGINT NOT NULL DEFAULT 0 CHECK (lifetime_net_earnings >= 0),
  weekly_earnings BIGINT NOT NULL DEFAULT 0 CHECK (weekly_earnings >= 0),
  monthly_earnings BIGINT NOT NULL DEFAULT 0 CHECK (monthly_earnings >= 0),
  completed_journeys INTEGER NOT NULL DEFAULT 0 CHECK (completed_journeys >= 0),
  successful_journeys INTEGER NOT NULL DEFAULT 0 CHECK (successful_journeys >= 0),
  reputation INTEGER NOT NULL DEFAULT 68 CHECK (reputation BETWEEN 0 AND 100),
  last_updated_at BIGINT NOT NULL,
  week_key TEXT NOT NULL,
  month_key TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.khalasi_processed_journeys (
  journey_id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL,
  processed_at BIGINT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_khalasi_players_lifetime
  ON public.khalasi_leaderboard_players (lifetime_net_earnings DESC);

CREATE INDEX IF NOT EXISTS idx_khalasi_players_weekly
  ON public.khalasi_leaderboard_players (week_key, weekly_earnings DESC);

CREATE INDEX IF NOT EXISTS idx_khalasi_players_monthly
  ON public.khalasi_leaderboard_players (month_key, monthly_earnings DESC);

CREATE INDEX IF NOT EXISTS idx_khalasi_players_journeys
  ON public.khalasi_leaderboard_players (completed_journeys DESC);

CREATE INDEX IF NOT EXISTS idx_khalasi_players_reputation
  ON public.khalasi_leaderboard_players (reputation DESC);

CREATE INDEX IF NOT EXISTS idx_khalasi_players_career_rank
  ON public.khalasi_leaderboard_players (career_rank_order DESC);

CREATE INDEX IF NOT EXISTS idx_khalasi_processed_journeys_player
  ON public.khalasi_processed_journeys (player_id);

-- Lock down direct client access via RLS; all writes flow through server-side
-- receipt validation using the Supabase service_role key in Cloudflare Workers.
ALTER TABLE public.khalasi_leaderboard_players ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.khalasi_processed_journeys ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.khalasi_leaderboard_players FROM anon, authenticated;
REVOKE ALL ON TABLE public.khalasi_processed_journeys FROM anon, authenticated;

GRANT ALL ON TABLE public.khalasi_leaderboard_players TO service_role;
GRANT ALL ON TABLE public.khalasi_processed_journeys TO service_role;

-- Atomic profile upsert preserving highest career rank achieved
CREATE OR REPLACE FUNCTION public.upsert_khalasi_profile(
  p_player_id TEXT,
  p_display_name TEXT,
  p_bus_name TEXT,
  p_avatar_color TEXT,
  p_career_stage TEXT,
  p_career_rank_order INTEGER,
  p_reputation INTEGER,
  p_last_updated_at BIGINT,
  p_week_key TEXT,
  p_month_key TEXT
)
RETURNS SETOF public.khalasi_leaderboard_players
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  INSERT INTO public.khalasi_leaderboard_players (
    player_id,
    display_name,
    bus_name,
    avatar_color,
    career_stage,
    career_rank_order,
    lifetime_net_earnings,
    weekly_earnings,
    monthly_earnings,
    completed_journeys,
    successful_journeys,
    reputation,
    last_updated_at,
    week_key,
    month_key
  ) VALUES (
    p_player_id,
    p_display_name,
    p_bus_name,
    p_avatar_color,
    p_career_stage,
    p_career_rank_order,
    0,
    0,
    0,
    0,
    0,
    p_reputation,
    p_last_updated_at,
    p_week_key,
    p_month_key
  )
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
  RETURNING *;
$$;

-- Atomic, idempotent journey settlement recording
CREATE OR REPLACE FUNCTION public.record_khalasi_journey(
  p_journey_id TEXT,
  p_player_id TEXT,
  p_display_name TEXT,
  p_bus_name TEXT,
  p_avatar_color TEXT,
  p_career_stage TEXT,
  p_career_rank_order INTEGER,
  p_earned_net BIGINT,
  p_passengers_served INTEGER,
  p_reputation INTEGER,
  p_now BIGINT,
  p_week_key TEXT,
  p_month_key TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_inserted_id TEXT;
  v_row public.khalasi_leaderboard_players;
BEGIN
  INSERT INTO public.khalasi_processed_journeys (journey_id, player_id, processed_at)
  VALUES (p_journey_id, p_player_id, p_now)
  ON CONFLICT (journey_id) DO NOTHING
  RETURNING journey_id INTO v_inserted_id;

  IF v_inserted_id IS NULL THEN
    SELECT * INTO v_row
    FROM public.khalasi_leaderboard_players
    WHERE player_id = p_player_id;

    RETURN jsonb_build_object(
      'duplicate', TRUE,
      'record', CASE WHEN FOUND THEN to_jsonb(v_row) ELSE NULL END
    );
  END IF;

  INSERT INTO public.khalasi_leaderboard_players (
    player_id,
    display_name,
    bus_name,
    avatar_color,
    career_stage,
    career_rank_order,
    lifetime_net_earnings,
    weekly_earnings,
    monthly_earnings,
    completed_journeys,
    successful_journeys,
    reputation,
    last_updated_at,
    week_key,
    month_key
  ) VALUES (
    p_player_id,
    p_display_name,
    p_bus_name,
    p_avatar_color,
    p_career_stage,
    p_career_rank_order,
    GREATEST(0, p_earned_net),
    GREATEST(0, p_earned_net),
    GREATEST(0, p_earned_net),
    1,
    GREATEST(0, p_passengers_served),
    p_reputation,
    p_now,
    p_week_key,
    p_month_key
  )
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
    lifetime_net_earnings = khalasi_leaderboard_players.lifetime_net_earnings + GREATEST(0, p_earned_net),
    weekly_earnings = CASE
      WHEN khalasi_leaderboard_players.week_key = p_week_key
      THEN khalasi_leaderboard_players.weekly_earnings + GREATEST(0, p_earned_net)
      ELSE GREATEST(0, p_earned_net)
    END,
    monthly_earnings = CASE
      WHEN khalasi_leaderboard_players.month_key = p_month_key
      THEN khalasi_leaderboard_players.monthly_earnings + GREATEST(0, p_earned_net)
      ELSE GREATEST(0, p_earned_net)
    END,
    completed_journeys = khalasi_leaderboard_players.completed_journeys + 1,
    successful_journeys = khalasi_leaderboard_players.successful_journeys + GREATEST(0, p_passengers_served),
    reputation = EXCLUDED.reputation,
    last_updated_at = EXCLUDED.last_updated_at,
    week_key = p_week_key,
    month_key = p_month_key
  RETURNING * INTO v_row;

  RETURN jsonb_build_object(
    'duplicate', FALSE,
    'record', to_jsonb(v_row)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.upsert_khalasi_profile(TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER, INTEGER, BIGINT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.record_khalasi_journey(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER, BIGINT, INTEGER, INTEGER, BIGINT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.upsert_khalasi_profile(TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER, INTEGER, BIGINT, TEXT, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.record_khalasi_journey(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER, BIGINT, INTEGER, INTEGER, BIGINT, TEXT, TEXT) TO service_role;
