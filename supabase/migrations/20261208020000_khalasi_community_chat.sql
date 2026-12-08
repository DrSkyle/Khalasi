-- Microbus Khalasi — Community Chat & Feedback Board
-- Access restricted to service_role (Cloudflare Worker API) via RLS.

CREATE TABLE IF NOT EXISTS public.khalasi_community_messages (
  id BIGSERIAL PRIMARY KEY,
  player_id TEXT NOT NULL,
  display_name TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at BIGINT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_khalasi_community_created
  ON public.khalasi_community_messages (created_at DESC);

ALTER TABLE public.khalasi_community_messages ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.khalasi_community_messages FROM anon, authenticated;
GRANT ALL ON TABLE public.khalasi_community_messages TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.khalasi_community_messages_id_seq TO service_role;
