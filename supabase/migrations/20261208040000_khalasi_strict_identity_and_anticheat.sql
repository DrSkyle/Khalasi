-- Enforce immutable player display_name & bus_name once registered,
-- plus strict time-based anti-cheat caps on mid-route leaderboard syncs.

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
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_existing public.khalasi_leaderboard_players;
  v_elapsed_sec DOUBLE PRECISION;
  v_max_gain BIGINT;
  v_max_pax INTEGER;
  v_target_earned BIGINT;
  v_new_earned BIGINT;
  v_delta_earned BIGINT;
  v_target_pax INTEGER;
  v_new_pax INTEGER;
  v_locked_name TEXT;
  v_locked_bus TEXT;
  v_row public.khalasi_leaderboard_players;
BEGIN
  SELECT * INTO v_existing
  FROM public.khalasi_leaderboard_players
  WHERE player_id = p_player_id
  FOR UPDATE;

  IF NOT FOUND THEN
    v_new_earned := LEAST(120, GREATEST(0, COALESCE(p_lifetime_earned, 0)));
    v_new_pax := LEAST(5, GREATEST(0, COALESCE(p_passengers_served, 0)));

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
      v_new_earned,
      v_new_earned,
      v_new_earned,
      0,
      v_new_pax,
      LEAST(100, GREATEST(0, p_reputation)),
      p_last_updated_at,
      p_week_key,
      p_month_key
    )
    RETURNING * INTO v_row;

    RETURN NEXT v_row;
    RETURN;
  END IF;

  -- Lock registered identity & bus plate permanently once set
  v_locked_name := CASE
    WHEN v_existing.display_name IS NOT NULL
      AND v_existing.display_name <> ''
      AND v_existing.display_name <> 'Kathmandu Rider'
    THEN v_existing.display_name
    ELSE p_display_name
  END;

  v_locked_bus := CASE
    WHEN v_existing.bus_name IS NOT NULL
      AND v_existing.bus_name <> ''
      AND v_existing.bus_name <> 'बा २ ख ४८२१ · हिमाल यातायात'
    THEN v_existing.bus_name
    ELSE p_bus_name
  END;

  v_elapsed_sec := GREATEST(1.0, (p_last_updated_at - v_existing.last_updated_at) / 1000.0);
  v_max_gain := LEAST(600, GREATEST(40, ROUND(v_elapsed_sec * 30.0)::BIGINT));
  v_max_pax := LEAST(25, GREATEST(2, CEIL(v_elapsed_sec / 2.0)::INTEGER));

  v_target_earned := COALESCE(p_lifetime_earned, v_existing.lifetime_net_earnings);
  IF v_target_earned > v_existing.lifetime_net_earnings THEN
    v_delta_earned := LEAST(v_max_gain, v_target_earned - v_existing.lifetime_net_earnings);
  ELSE
    v_delta_earned := 0;
  END IF;
  v_new_earned := v_existing.lifetime_net_earnings + v_delta_earned;

  v_target_pax := COALESCE(p_passengers_served, v_existing.successful_journeys);
  IF v_target_pax > v_existing.successful_journeys THEN
    v_new_pax := v_existing.successful_journeys + LEAST(v_max_pax, v_target_pax - v_existing.successful_journeys);
  ELSE
    v_new_pax := v_existing.successful_journeys;
  END IF;

  UPDATE public.khalasi_leaderboard_players SET
    display_name = v_locked_name,
    bus_name = v_locked_bus,
    avatar_color = p_avatar_color,
    career_stage = CASE
      WHEN p_career_rank_order >= v_existing.career_rank_order
      THEN p_career_stage
      ELSE v_existing.career_stage
    END,
    career_rank_order = GREATEST(v_existing.career_rank_order, p_career_rank_order),
    lifetime_net_earnings = v_new_earned,
    weekly_earnings = CASE
      WHEN v_existing.week_key = p_week_key
      THEN v_existing.weekly_earnings + v_delta_earned
      ELSE v_delta_earned
    END,
    monthly_earnings = CASE
      WHEN v_existing.month_key = p_month_key
      THEN v_existing.monthly_earnings + v_delta_earned
      ELSE v_delta_earned
    END,
    successful_journeys = v_new_pax,
    reputation = LEAST(100, GREATEST(0, p_reputation)),
    last_updated_at = GREATEST(v_existing.last_updated_at, p_last_updated_at),
    week_key = p_week_key,
    month_key = p_month_key
  WHERE player_id = p_player_id
  RETURNING * INTO v_row;

  RETURN NEXT v_row;
END;
$$;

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
    LEAST(100, GREATEST(0, p_reputation)),
    p_now,
    p_week_key,
    p_month_key
  )
  ON CONFLICT (player_id) DO UPDATE SET
    display_name = CASE
      WHEN khalasi_leaderboard_players.display_name IS NOT NULL
        AND khalasi_leaderboard_players.display_name <> ''
        AND khalasi_leaderboard_players.display_name <> 'Kathmandu Rider'
      THEN khalasi_leaderboard_players.display_name
      ELSE EXCLUDED.display_name
    END,
    bus_name = CASE
      WHEN khalasi_leaderboard_players.bus_name IS NOT NULL
        AND khalasi_leaderboard_players.bus_name <> ''
        AND khalasi_leaderboard_players.bus_name <> 'बा २ ख ४८२१ · हिमाल यातायात'
      THEN khalasi_leaderboard_players.bus_name
      ELSE EXCLUDED.bus_name
    END,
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
    reputation = LEAST(100, GREATEST(0, EXCLUDED.reputation)),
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
