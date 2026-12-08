import { handleLeaderboardApiRequest } from '../src/server/leaderboardApi';
import { SupabaseLeaderboardStore } from '../src/server/leaderboardStore';

export interface AssetsBinding {
  fetch(request: Request | string): Promise<Response>;
}

export interface WorkerEnv {
  ASSETS: AssetsBinding;
  SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
      const supabaseUrl = env.SUPABASE_URL?.trim() ?? '';
      const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? '';
      const configured = Boolean(supabaseUrl && serviceRoleKey);

      const store = configured
        ? new SupabaseLeaderboardStore({
            url: supabaseUrl,
            serviceRoleKey,
          })
        : null;

      return handleLeaderboardApiRequest(request, {
        store,
        externalDatabaseConfigured: configured,
        databaseStatus: configured ? 'connected' : 'not_configured',
        ...(configured ? {} : { databaseReason: 'missing_supabase_secrets' }),
      });
    }

    return env.ASSETS.fetch(request);
  },
};
