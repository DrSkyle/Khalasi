-- Microbus Khalasi — Anonymous Cloud Save Persistence
-- Stores full SavedCareer JSONB keyed by anonymous player_id.
-- Access is restricted to service_role (Cloudflare Worker API) via RLS.

CREATE TABLE IF NOT EXISTS public.khalasi_player_saves (
  player_id TEXT PRIMARY KEY,
  save_data JSONB NOT NULL,
  updated_at BIGINT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_khalasi_player_saves_updated
  ON public.khalasi_player_saves (updated_at DESC);

ALTER TABLE public.khalasi_player_saves ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.khalasi_player_saves FROM anon, authenticated;
GRANT ALL ON TABLE public.khalasi_player_saves TO service_role;
