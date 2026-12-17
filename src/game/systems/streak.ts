/**
 * Daily play streak. Stored separately from the career save so it survives
 * "New Game" and never conflicts with cloud save merging.
 *
 * Playing on consecutive UTC days grows the streak; the cash bonus follows a
 * 7-day cycle and arrives in the Khalasi's cash bag when a route starts.
 */

const STREAK_KEY = 'khalasi_daily_streak_v1';

export const STREAK_REWARDS = [50, 75, 100, 125, 150, 200, 400] as const;

export interface StreakData {
  lastDay: string; // UTC date key of last claimed day, '' if never
  streak: number; // consecutive days including lastDay
  best: number;
  totalDays: number;
}

export interface StreakPreview {
  data: StreakData;
  /** Streak value after today's claim */
  nextStreak: number;
  /** Position in the 7-day cycle for today's reward (0..6) */
  cycleIndex: number;
  reward: number;
  claimable: boolean;
  /** Streak that is currently alive (0 if broken) */
  activeStreak: number;
}

const EMPTY: StreakData = { lastDay: '', streak: 0, best: 0, totalDays: 0 };

export function dayKey(now: Date): string {
  return now.toISOString().slice(0, 10);
}

function dayNumber(key: string): number {
  return Math.floor(Date.parse(`${key}T00:00:00Z`) / 86_400_000);
}

export function rewardForStreak(streak: number): number {
  const idx = (Math.max(1, streak) - 1) % STREAK_REWARDS.length;
  return STREAK_REWARDS[idx];
}

export function previewStreak(data: StreakData, now = new Date()): StreakPreview {
  const today = dayKey(now);
  if (data.lastDay === today) {
    return {
      data,
      nextStreak: data.streak,
      cycleIndex: (data.streak - 1) % STREAK_REWARDS.length,
      reward: 0,
      claimable: false,
      activeStreak: data.streak,
    };
  }
  const gap = data.lastDay ? dayNumber(today) - dayNumber(data.lastDay) : Infinity;
  const alive = gap === 1 ? data.streak : 0;
  const nextStreak = alive + 1;
  return {
    data,
    nextStreak,
    cycleIndex: (nextStreak - 1) % STREAK_REWARDS.length,
    reward: rewardForStreak(nextStreak),
    claimable: true,
    activeStreak: alive,
  };
}

export function applyStreakClaim(data: StreakData, now = new Date()): StreakData {
  const p = previewStreak(data, now);
  if (!p.claimable) return data;
  return {
    lastDay: dayKey(now),
    streak: p.nextStreak,
    best: Math.max(data.best, p.nextStreak),
    totalDays: data.totalDays + 1,
  };
}

export function loadStreak(): StreakData {
  try {
    const raw = window.localStorage.getItem(STREAK_KEY);
    if (!raw) return { ...EMPTY };
    const p = JSON.parse(raw) as Partial<StreakData>;
    return {
      lastDay: typeof p.lastDay === 'string' ? p.lastDay : '',
      streak: Math.max(0, Number(p.streak) || 0),
      best: Math.max(0, Number(p.best) || 0),
      totalDays: Math.max(0, Number(p.totalDays) || 0),
    };
  } catch {
    return { ...EMPTY };
  }
}

function saveStreak(data: StreakData): void {
  try {
    window.localStorage.setItem(STREAK_KEY, JSON.stringify(data));
  } catch {
    // storage unavailable — streak is a nice-to-have
  }
}

/** Claims today's bonus (if any). Returns the cash to award and new streak. */
export function claimTodayStreak(now = new Date()): { reward: number; streak: number } {
  const cur = loadStreak();
  const p = previewStreak(cur, now);
  if (!p.claimable) return { reward: 0, streak: cur.streak };
  const next = applyStreakClaim(cur, now);
  saveStreak(next);
  return { reward: p.reward, streak: next.streak };
}

const TUTORIAL_KEY = 'khalasi_tutorial_done_v1';

export function isTutorialDone(): boolean {
  try {
    return window.localStorage.getItem(TUTORIAL_KEY) === '1';
  } catch {
    return true;
  }
}

export function markTutorialDone(): void {
  try {
    window.localStorage.setItem(TUTORIAL_KEY, '1');
  } catch {
    // ignore
  }
}
