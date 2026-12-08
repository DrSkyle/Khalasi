import {
  Cloud,
  CloudOff,
  Search,
  Trophy,
  UserCheck,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { getCareerStageDef } from '../game/systems/careerSystem';
import {
  fetchLeaderboard,
  syncPlayerProfile,
  type LeaderboardResponse,
} from '../game/systems/leaderboardService';
import {
  getCategoryMetric,
  type LeaderboardCategory,
  type LeaderboardPlayerRecord,
} from '../game/systems/leaderboardValidator';
import type { GameState } from '../game/types';

interface LeaderboardModalProps {
  state: GameState;
  onUpdateProfile: (patch: { displayName: string; busName: string; avatarColor: string }) => void;
  onClose: () => void;
}

const CATEGORIES: ReadonlyArray<{
  id: LeaderboardCategory;
  label: string;
  format: (v: number, r: LeaderboardPlayerRecord) => string;
}> = [
  {
    id: 'lifetime_net_earnings',
    label: 'Lifetime Rs.',
    format: (v) => `Rs. ${v.toLocaleString()}`,
  },
  {
    id: 'weekly_earnings',
    label: 'Weekly Rs.',
    format: (v) => `Rs. ${v.toLocaleString()}`,
  },
  {
    id: 'monthly_earnings',
    label: 'Monthly Rs.',
    format: (v) => `Rs. ${v.toLocaleString()}`,
  },
  {
    id: 'completed_journeys',
    label: 'Loops',
    format: (v) => `${v} loops`,
  },
  {
    id: 'successful_journeys',
    label: 'Riders',
    format: (v) => `${v} riders`,
  },
  {
    id: 'reputation',
    label: 'Reputation',
    format: (v) => `${v}%`,
  },
  {
    id: 'career_stage',
    label: 'Career Rank',
    format: (_v, r) => getCareerStageDef(r.careerStage).nepaliTitle,
  },
];

const AVATAR_SWATCHES = ['#c45b3b', '#2f6f6d', '#c98e2b', '#7b3e62', '#3d5c8a'];

export function LeaderboardModal({
  state,
  onUpdateProfile,
  onClose,
}: LeaderboardModalProps) {
  const [category, setCategory] = useState<LeaderboardCategory>('lifetime_net_earnings');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<LeaderboardResponse | null>(null);
  const [selectedRival, setSelectedRival] = useState<(LeaderboardPlayerRecord & { rank: number }) | null>(null);

  const [displayName, setDisplayName] = useState(state.profile.displayName);
  const [busName, setBusName] = useState(state.customization.busName);
  const [avatarColor, setAvatarColor] = useState(state.profile.avatarColor);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileNotice, setProfileNotice] = useState<string | null>(null);

  const loadBoard = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      const res = await fetchLeaderboard(category, state, searchQuery);
      setData(res);
      if (!silent) setLoading(false);
    },
    [category, searchQuery, state]
  );

  // Auto-sync & auto-refresh leaderboard on open and every 5 seconds
  useEffect(() => {
    let cancelled = false;
    void syncPlayerProfile(state).then(() => {
      if (!cancelled) void loadBoard(false);
    });
    const timer = window.setInterval(() => {
      void syncPlayerProfile(state).then(() => {
        if (!cancelled) void loadBoard(true);
      });
    }, 5000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [loadBoard, state]);

  const handleSaveProfile = async () => {
    setSavingProfile(true);
    setProfileNotice(null);
    onUpdateProfile({ displayName, busName, avatarColor });
    const res = await syncPlayerProfile(state);
    setSavingProfile(false);
    setProfileNotice(
      res.online
        ? 'Profile synced to leaderboard server.'
        : 'Saved locally (server offline).'
    );
    await loadBoard();
  };

  const activeCategoryDef =
    CATEGORIES.find((c) => c.id === category) ?? CATEGORIES[0];

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Kathmandu Khalasi Leaderboards"
      data-testid="leaderboard-modal"
    >
      <div className="ticket-panel flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b-2 border-[#3c2924] bg-[#2a1d1e] px-5 py-4 text-[#f6ead4]">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-[#f4be55]">
              <span>काठमाडौं यातायात वरीयता</span>
              {data && (
                <span
                  className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                    data.online
                      ? 'bg-[#2e6b43] text-[#f2faec]'
                      : 'bg-[#6e4c36] text-[#fcebd2]'
                  }`}
                >
                  {data.online ? (
                    <>
                      <Cloud className="h-3 w-3" />
                      {typeof data.activeNow === 'number'
                        ? `${data.activeNow} active now · ${data.totalPlayers} ranked`
                        : `${data.totalPlayers} ranked`}
                    </>
                  ) : (
                    <>
                      <CloudOff className="h-3 w-3" />
                      Local Offline Record
                    </>
                  )}
                </span>
              )}
            </div>
            <h2 className="font-pixel text-2xl text-[#fff5e2]">
              Kathmandu Leaderboards
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close leaderboard"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-[#6e5248] bg-[#3d2a2c] text-[#f6ead4] hover:bg-[#52393b]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="warm-scroll flex-1 space-y-4 overflow-y-auto p-5">
          {/* Player Identity Card */}
          <div className="rounded-lg border border-[#c7a983] bg-[#ebd8ba] p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-extrabold text-[#241618]">
                <UserCheck className="h-4 w-4 text-[#2e6b43]" />
                <span>Your Operator Profile</span>
                {data?.playerRank && (
                  <span className="font-mono-num rounded bg-[#241819] px-2 py-0.5 text-[11px] text-[#f5ca69]">
                    Rank #{data.playerRank}
                  </span>
                )}
              </div>
              {profileNotice && (
                <span className="text-[11px] font-semibold text-[#2e6b43]">
                  {profileNotice}
                </span>
              )}
            </div>

            <div className="mt-2.5 grid gap-2 sm:grid-cols-[1fr_1fr_auto_auto]">
              <input
                type="text"
                value={displayName}
                maxLength={24}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Display Name"
                aria-label="Player display name"
                className="rounded-md border border-[#a88c6c] bg-[#fdf5e6] px-2.5 py-1.5 text-xs font-semibold text-[#241618]"
              />
              <input
                type="text"
                value={busName}
                maxLength={32}
                onChange={(e) => setBusName(e.target.value)}
                placeholder="Microbus Name"
                aria-label="Microbus name"
                className="rounded-md border border-[#a88c6c] bg-[#fdf5e6] px-2.5 py-1.5 text-xs font-semibold text-[#241618]"
              />
              <div className="flex items-center gap-1">
                {AVATAR_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    aria-label={`Choose badge color ${hex}`}
                    onClick={() => setAvatarColor(hex)}
                    style={{ backgroundColor: hex }}
                    className={`h-6 w-6 cursor-pointer rounded-full border-2 ${
                      avatarColor === hex ? 'border-[#241618] scale-110' : 'border-transparent'
                    }`}
                  />
                ))}
              </div>
              <button
                type="button"
                disabled={savingProfile}
                onClick={() => void handleSaveProfile()}
                className="cursor-pointer rounded-md border-2 border-[#3c2924] bg-[#f4be55] px-3 py-1.5 text-xs font-extrabold text-[#241618] hover:bg-[#ffcf6e] disabled:opacity-60"
              >
                {savingProfile ? 'Saving...' : 'Save & Sync'}
              </button>
            </div>
          </div>

          {/* Weekly Prize Pool + Community Pool Banner */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#d6aa5c] bg-[#2a1d1e] px-3.5 py-2.5 text-[#f6ead4]">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#f5ca69]">
                <Trophy className="h-3.5 w-3.5 shrink-0" />
                <span>Weekly #1 Prize: Rs. 100 + Community Pool</span>
              </div>
              <p className="mt-0.5 text-[0.7rem] leading-snug text-[#dfd0ba]">
                Top Weekly Rs. earner wins Rs. 100 (eSewa / Top-up) + 50% of{' '}
                <a
                  href="https://www.app.reffero.com/skyyy"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-bold text-[#f5ca69] underline hover:text-[#ffe08a]"
                >
                  Chiya with Dev
                </a>{' '}
                tips. Claim in{' '}
                <a
                  href="https://discord.gg/MkKkPFPuf"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-bold text-[#9aa5ff] underline hover:text-white"
                >
                  Discord
                </a>{' '}
                with your bus plate every Sunday!
              </p>
            </div>
          </div>

          {/* 7 Ranking Category Tabs */}
          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategory(cat.id)}
                className={`cursor-pointer rounded-md border px-2.5 py-1.5 text-xs font-bold ${
                  category === cat.id
                    ? 'border-[#3c2924] bg-[#2a1d1e] text-[#f5ca69]'
                    : 'border-[#c7a983] bg-[#faf2e3] text-[#4f362c] hover:bg-[#efe1ca]'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          {/* Search & Refresh */}
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#786557]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search player or microbus name..."
                aria-label="Search leaderboard"
                className="w-full rounded-md border border-[#b5946e] bg-[#fdf5e6] py-1.5 pr-3 pl-8 text-xs font-medium text-[#241618]"
              />
            </div>
          </div>

          {data?.error && (
            <div className="rounded-lg border border-[#b57c4a] bg-[#f7e7d0] px-3 py-2 text-xs font-semibold text-[#6e3d1d]">
              {data.error}
            </div>
          )}

          {/* Standings Table */}
          <div className="overflow-hidden rounded-lg border border-[#c7a983] bg-[#faf2e3]">
            {loading ? (
              <div className="p-6 text-center text-xs font-semibold text-[#694635]">
                Loading Kathmandu standings...
              </div>
            ) : !data || data.entries.length === 0 ? (
              <div className="p-6 text-center text-xs leading-relaxed text-[#5e4439]">
                <Trophy className="mx-auto mb-2 h-6 w-6 text-[#b58a4a]" />
                No verified journeys recorded yet. Save your profile above or complete a
                Kalanki–Koteshwor loop to post the first official entry!
              </div>
            ) : (
              <div className="divide-y divide-[#e0ceaf]">
                {data.entries.map((entry) => {
                  const isMe = entry.playerId === state.profile.playerId;
                  const metricVal = getCategoryMetric(entry, category);
                  return (
                    <button
                      key={entry.playerId}
                      type="button"
                      onClick={() => setSelectedRival(entry)}
                      className={`flex w-full cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors ${
                        isMe
                          ? 'bg-[#f4e4bf] hover:bg-[#edd8a8]'
                          : 'hover:bg-[#f2e7d2]'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="font-mono-num w-7 text-center text-xs font-extrabold text-[#5e4439]">
                          #{entry.rank}
                        </span>
                        <span
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-extrabold text-white"
                          style={{ backgroundColor: entry.avatarColor }}
                        >
                          {entry.displayName.slice(0, 1).toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <div className="truncate text-xs font-extrabold text-[#241618]">
                            {entry.displayName} {isMe && '(You)'}
                          </div>
                          <div className="truncate text-[11px] text-[#694635]">
                            {entry.busName} · {getCareerStageDef(entry.careerStage).nepaliTitle}
                          </div>
                        </div>
                      </div>

                      <div className="font-mono-num shrink-0 text-right text-xs font-extrabold text-[#241618]">
                        {activeCategoryDef.format(metricVal, entry)}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Side-by-Side Comparison Panel when clicking any player */}
          {selectedRival && (
            <div className="rounded-lg border-2 border-[#3c2924] bg-[#ebd8ba] p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-[#241618]">
                  Profile Comparison: You vs {selectedRival.displayName}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedRival(null)}
                  className="cursor-pointer text-[11px] font-bold text-[#694635] underline"
                >
                  Close
                </button>
              </div>
              <div className="mt-2 grid grid-cols-3 gap-2 text-center text-xs">
                <div className="rounded bg-[#faf2e3] p-2">
                  <div className="text-[10px] font-bold text-[#694635]">LIFETIME</div>
                  <div className="font-mono-num font-extrabold text-[#241618]">
                    Rs. {state.lifetimeEarned.toLocaleString()} vs Rs.{' '}
                    {selectedRival.lifetimeNetEarnings.toLocaleString()}
                  </div>
                </div>
                <div className="rounded bg-[#faf2e3] p-2">
                  <div className="text-[10px] font-bold text-[#694635]">REPUTATION</div>
                  <div className="font-mono-num font-extrabold text-[#241618]">
                    {state.career.reputation}% vs {selectedRival.reputation}%
                  </div>
                </div>
                <div className="rounded bg-[#faf2e3] p-2">
                  <div className="text-[10px] font-bold text-[#694635]">LOOPS</div>
                  <div className="font-mono-num font-extrabold text-[#241618]">
                    {state.career.routeLoopsCompleted} vs {selectedRival.completedJourneys}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
