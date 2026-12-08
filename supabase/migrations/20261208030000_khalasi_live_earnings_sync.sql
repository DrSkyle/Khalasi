-- Allow upsert_khalasi_profile to sync live earnings & riders served mid-route
-- so players see their cash & progress on the leaderboard immediately.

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
  p_month_key TEXT,
  p_lifetime_earned BIGINT DEFAULT NULL,
  p_passengers_served INTEGER DEFAULT NULL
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
    GREATEST(0, COALESCE(p_lifetime_earned, 0)),
    GREATEST(0, COALESCE(p_lifetime_earned, 0)),
    GREATEST(0, COALESCE(p_lifetime_earned, 0)),
    0,
    GREATEST(0, COALESCE(p_passengers_served, 0)),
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
    lifetime_net_earnings = CASE
      WHEN p_lifetime_earned IS NOT NULL
      THEN GREATEST(khalasi_leaderboard_players.lifetime_net_earnings, GREATEST(0, p_lifetime_earned))
      ELSE khalasi_leaderboard_players.lifetime_net_earnings
    END,
    weekly_earnings = CASE
      WHEN p_lifetime_earned IS NOT NULL AND GREATEST(0, p_lifetime_earned) > khalasi_leaderboard_players.lifetime_net_earnings
      THEN (
        CASE
          WHEN khalasi_leaderboard_players.week_key = p_week_key
          THEN khalasi_leaderboard_players.weekly_earnings + (GREATEST(0, p_lifetime_earned) - khalasi_leaderboard_players.lifetime_net_earnings)
          ELSE GREATEST(0, p_lifetime_earned) - khalasi_leaderboard_players.lifetime_net_earnings
        END
      )
      ELSE khalasi_leaderboard_players.weekly_earnings
    END,
    monthly_earnings = CASE
      WHEN p_lifetime_earned IS NOT NULL AND GREATEST(0, p_lifetime_earned) > khalasi_leaderboard_players.lifetime_net_earnings
      THEN (
        CASE
          WHEN khalasi_leaderboard_players.month_key = p_month_key
          THEN khalasi_leaderboard_players.monthly_earnings + (GREATEST(0, p_lifetime_earned) - khalasi_leaderboard_players.lifetime_net_earnings)
          ELSE GREATEST(0, p_lifetime_earned) - khalasi_leaderboard_players.lifetime_net_earnings
        END
      )
      ELSE khalasi_leaderboard_players.monthly_earnings
    END,
    successful_journeys = CASE
      WHEN p_passengers_served IS NOT NULL
      THEN GREATEST(khalasi_leaderboard_players.successful_journeys, GREATEST(0, p_passengers_served))
      ELSE khalasi_leaderboard_players.successful_journeys
    END,
    reputation = EXCLUDED.reputation,
    last_updated_at = EXCLUDED.last_updated_at,
    week_key = p_week_key,
    month_key = p_month_key
  RETURNING *;
$$;

REVOKE ALL ON FUNCTION public.upsert_khalasi_profile(TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER, INTEGER, BIGINT, TEXT, TEXT, BIGINT, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.upsert_khalasi_profile(TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER, INTEGER, BIGINT, TEXT, TEXT, BIGINT, INTEGER) TO service_role;
