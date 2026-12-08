import type {
  AchievementId,
  BusCondition,
  BusCustomization,
  CareerState,
  GameSettings,
  GameState,
  GarageUpgrades,
  ObjectiveProgress,
  PlayerProfile,
  RecurringPassengerMemory,
} from '../types';
import { createInitialCareerState } from './careerSystem';
import {
  createInitialCondition,
  createInitialCustomization,
  createInitialUpgrades,
} from './garageSystem';
import {
  generateDailyObjectives,
  generateWeeklyChallenges,
  getDateKey,
  getWeekKey,
} from './objectivesSystem';

const SAVE_KEY_V4 = 'microbus_khalasi_career_v4';
const SAVE_KEY_V3 = 'microbus_khalasi_career_v3';
const ANON_PLAYER_ID_KEY = 'khalasi_anon_player_id';
const ANON_COOKIE_NAME = 'khalasi_pid';
const ACTIVE_SESSION_KEY = 'khalasi_active_session';

export interface SavedCareer {
  version: 3 | 4;
  year: number;
  month: number;
  lapsCompleted: number;
  cash: number;
  lifetimeEarned: number;
  honestyScore: number;
  busTierIndex: number;
  hasLicense: boolean;
  ownsBus: boolean;
  totalFaresCollected: number;
  totalLiesSucceeded: number;
  totalLiesCaught: number;
  totalSeatsMatched: number;
  driverName: string;
  driverAge: number;
  driverRetired: boolean;
  driverGeneration: number;
  driverTrust: number;
  settings: GameSettings;
  savedAt: number;
  // Save v4 expanded persistent state
  career?: CareerState;
  upgrades?: GarageUpgrades;
  condition?: BusCondition;
  customization?: BusCustomization;
  recurringMemory?: Record<string, RecurringPassengerMemory>;
  dailyDateKey?: string;
  dailyObjectives?: ObjectiveProgress[];
  weeklyKey?: string;
  weeklyChallenges?: ObjectiveProgress[];
  achievements?: AchievementId[];
  profile?: PlayerProfile;
  eventsResolved?: number;
}

function readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const prefix = `${name}=`;
  for (const part of document.cookie.split(';')) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) {
      const val = decodeURIComponent(trimmed.slice(prefix.length)).trim();
      if (/^[a-zA-Z0-9_-]{8,48}$/.test(val)) return val;
    }
  }
  return null;
}

function writeCookie(name: string, value: string): void {
  if (typeof document === 'undefined') return;
  const secure =
    typeof window !== 'undefined' && window.location.protocol === 'https:'
      ? '; Secure'
      : '';
  document.cookie = `${name}=${encodeURIComponent(value)}; Max-Age=31536000; Path=/; SameSite=Lax${secure}`;
}

export function getOrCreateAnonPlayerId(): string {
  let existing: string | null = null;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const ls = window.localStorage.getItem(ANON_PLAYER_ID_KEY)?.trim() ?? '';
      if (/^[a-zA-Z0-9_-]{8,48}$/.test(ls)) existing = ls;
    }
  } catch {
    // ignore storage errors
  }

  if (!existing) {
    existing = readCookie(ANON_COOKIE_NAME);
  }

  if (!existing) {
    const uuid =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().replace(/-/g, '').slice(0, 20)
        : `${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
    existing = `plr_${uuid}`;
  }

  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(ANON_PLAYER_ID_KEY, existing);
    }
  } catch {
    // ignore
  }
  writeCookie(ANON_COOKIE_NAME, existing);
  return existing;
}

export function createDefaultProfile(): PlayerProfile {
  return {
    playerId: getOrCreateAnonPlayerId(),
    displayName: 'Kathmandu Rider',
    busName: 'बा २ ख ४८२१ · हिमाल यातायात',
    avatarColor: '#c45b3b',
  };
}

export function extractCareerSave(state: GameState): SavedCareer {
  return {
    version: 4,
    year: state.year,
    month: state.month,
    lapsCompleted: state.lapsCompleted,
    cash: state.cash,
    lifetimeEarned: state.lifetimeEarned,
    honestyScore: state.honestyScore,
    busTierIndex: state.busTierIndex,
    hasLicense: state.hasLicense,
    ownsBus: state.ownsBus,
    totalFaresCollected: state.totalFaresCollected,
    totalLiesSucceeded: state.totalLiesSucceeded,
    totalLiesCaught: state.totalLiesCaught,
    totalSeatsMatched: state.totalSeatsMatched,
    driverName: state.driver.name,
    driverAge: state.driver.age,
    driverRetired: state.driver.retired,
    driverGeneration: state.driver.generation,
    driverTrust: state.driver.trust,
    settings: { ...state.settings },
    savedAt: Date.now(),
    career: {
      ...state.career,
      training: { ...state.career.training },
    },
    upgrades: { ...state.upgrades },
    condition: { ...state.condition },
    customization: { ...state.customization },
    recurringMemory: structuredCloneSafe(state.recurringMemory),
    dailyDateKey: state.dailyDateKey,
    dailyObjectives: state.dailyObjectives.map((o) => ({ ...o })),
    weeklyKey: state.weeklyKey,
    weeklyChallenges: state.weeklyChallenges.map((o) => ({ ...o })),
    achievements: [...state.achievements],
    profile: { ...state.profile },
    eventsResolved: state.dynamicEvents.eventsResolved,
  };
}

function structuredCloneSafe<T>(val: T): T {
  try {
    return JSON.parse(JSON.stringify(val)) as T;
  } catch {
    return val;
  }
}

/**
 * Migrates v3 saves safely into v4 shape and sanitizes partial/corrupt optional fields.
 */
export function migrateSavedCareer(raw: unknown): SavedCareer | null {
  if (!raw || typeof raw !== 'object') return null;
  const parsed = raw as Partial<SavedCareer>;
  if (
    (parsed.version !== 3 && parsed.version !== 4) ||
    typeof parsed.cash !== 'number' ||
    !Number.isFinite(parsed.cash)
  ) {
    return null;
  }

  const today = getDateKey();
  const week = getWeekKey();
  const hasLicense = Boolean(parsed.hasLicense);
  const ownsBus = Boolean(parsed.ownsBus);
  const defaultCareer = createInitialCareerState(
    hasLicense,
    ownsBus,
    typeof parsed.driverTrust === 'number' ? parsed.driverTrust : 68
  );
  const defaultUpgrades = createInitialUpgrades();
  const defaultCondition = createInitialCondition();
  const defaultCustomization = createInitialCustomization();
  const defaultProfile = createDefaultProfile();

  const dailyValid =
    parsed.dailyDateKey === today &&
    Array.isArray(parsed.dailyObjectives) &&
    parsed.dailyObjectives.length > 0;
  const weeklyValid =
    parsed.weeklyKey === week &&
    Array.isArray(parsed.weeklyChallenges) &&
    parsed.weeklyChallenges.length > 0;

  return {
    version: 4,
    year: typeof parsed.year === 'number' && parsed.year >= 1 ? parsed.year : 1,
    month: typeof parsed.month === 'number' && parsed.month >= 1 && parsed.month <= 12 ? parsed.month : 1,
    lapsCompleted: typeof parsed.lapsCompleted === 'number' ? Math.max(0, parsed.lapsCompleted) : 0,
    cash: Math.max(0, Math.round(parsed.cash)),
    lifetimeEarned:
      typeof parsed.lifetimeEarned === 'number'
        ? Math.max(0, Math.round(parsed.lifetimeEarned))
        : Math.max(0, Math.round(parsed.cash)),
    honestyScore:
      typeof parsed.honestyScore === 'number'
        ? Math.max(0, Math.min(100, parsed.honestyScore))
        : 75,
    busTierIndex:
      typeof parsed.busTierIndex === 'number' ? Math.max(0, Math.min(2, parsed.busTierIndex)) : 0,
    hasLicense,
    ownsBus,
    totalFaresCollected: typeof parsed.totalFaresCollected === 'number' ? parsed.totalFaresCollected : 0,
    totalLiesSucceeded: typeof parsed.totalLiesSucceeded === 'number' ? parsed.totalLiesSucceeded : 0,
    totalLiesCaught: typeof parsed.totalLiesCaught === 'number' ? parsed.totalLiesCaught : 0,
    totalSeatsMatched: typeof parsed.totalSeatsMatched === 'number' ? parsed.totalSeatsMatched : 0,
    driverName: typeof parsed.driverName === 'string' && parsed.driverName ? parsed.driverName : 'माइला दाइ',
    driverAge: typeof parsed.driverAge === 'number' ? parsed.driverAge : 46,
    driverRetired: Boolean(parsed.driverRetired),
    driverGeneration: typeof parsed.driverGeneration === 'number' ? parsed.driverGeneration : 1,
    driverTrust: typeof parsed.driverTrust === 'number' ? parsed.driverTrust : 68,
    settings: {
      muted: Boolean(parsed.settings?.muted),
      masterVolume: typeof parsed.settings?.masterVolume === 'number' ? parsed.settings.masterVolume : 0.78,
      sfxVolume: typeof parsed.settings?.sfxVolume === 'number' ? parsed.settings.sfxVolume : 0.85,
      radioVolume: typeof parsed.settings?.radioVolume === 'number' ? parsed.settings.radioVolume : 0.55,
      reducedMotion: Boolean(parsed.settings?.reducedMotion),
    },
    savedAt: typeof parsed.savedAt === 'number' ? parsed.savedAt : Date.now(),
    career: (() => {
      const merged = parsed.career
        ? {
            ...defaultCareer,
            ...parsed.career,
            training: { ...defaultCareer.training, ...(parsed.career.training ?? {}) },
          }
        : defaultCareer;
      const earnedDriver =
        Boolean(parsed.hasLicense) ||
        merged.stage === 'driver_training' ||
        merged.stage === 'driver' ||
        merged.stage === 'bus_operator';
      if (!earnedDriver) {
        merged.role = 'khalasi';
        merged.driverUnlocked = false;
      }
      return merged;
    })(),
    upgrades: parsed.upgrades ? { ...defaultUpgrades, ...parsed.upgrades } : defaultUpgrades,
    condition: parsed.condition ? { ...defaultCondition, ...parsed.condition } : defaultCondition,
    customization: parsed.customization
      ? { ...defaultCustomization, ...parsed.customization }
      : defaultCustomization,
    recurringMemory:
      parsed.recurringMemory && typeof parsed.recurringMemory === 'object'
        ? parsed.recurringMemory
        : {},
    dailyDateKey: today,
    dailyObjectives: dailyValid ? parsed.dailyObjectives! : generateDailyObjectives(today),
    weeklyKey: week,
    weeklyChallenges: weeklyValid ? parsed.weeklyChallenges! : generateWeeklyChallenges(week),
    achievements: Array.isArray(parsed.achievements) ? parsed.achievements : [],
    profile: parsed.profile
      ? { ...defaultProfile, ...parsed.profile }
      : {
          ...defaultProfile,
          busName: parsed.customization?.busName ?? defaultCustomization.busName,
        },
    eventsResolved: typeof parsed.eventsResolved === 'number' ? parsed.eventsResolved : 0,
  };
}

export function saveCareer(
  state: GameState,
  storage?: Pick<Storage, 'setItem'>
): boolean {
  try {
    const store =
      storage ??
      (typeof window !== 'undefined' ? window.localStorage : undefined);
    if (!store) return false;
    const payload = JSON.stringify(extractCareerSave(state));
    store.setItem(SAVE_KEY_V4, payload);
    // Keep v3 mirror updated for seamless downgrade/existing test compatibility
    store.setItem(SAVE_KEY_V3, payload);
    return true;
  } catch {
    return false;
  }
}

export function loadCareer(
  storage?: Pick<Storage, 'getItem'>
): SavedCareer | null {
  try {
    const store =
      storage ??
      (typeof window !== 'undefined' ? window.localStorage : undefined);
    if (!store) return null;
    const rawV4 = store.getItem(SAVE_KEY_V4);
    if (rawV4) {
      const migrated = migrateSavedCareer(JSON.parse(rawV4));
      if (migrated) return migrated;
    }
    const rawV3 = store.getItem(SAVE_KEY_V3);
    if (rawV3) {
      return migrateSavedCareer(JSON.parse(rawV3));
    }
    return null;
  } catch {
    return null;
  }
}

export function clearCareer(storage?: Pick<Storage, 'removeItem'>): void {
  try {
    const store =
      storage ??
      (typeof window !== 'undefined' ? window.localStorage : undefined);
    store?.removeItem(SAVE_KEY_V4);
    store?.removeItem(SAVE_KEY_V3);
  } catch {
    // ignore
  }
}

export function writeSavedCareer(
  saved: SavedCareer,
  storage?: Pick<Storage, 'setItem'>
): boolean {
  try {
    const store =
      storage ??
      (typeof window !== 'undefined' ? window.localStorage : undefined);
    if (!store) return false;
    const payload = JSON.stringify(saved);
    store.setItem(SAVE_KEY_V4, payload);
    store.setItem(SAVE_KEY_V3, payload);
    return true;
  } catch {
    return false;
  }
}

export function getActiveSessionFlag(): boolean {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(ACTIVE_SESSION_KEY) === '1';
    }
  } catch {
    // ignore
  }
  return false;
}

export function setActiveSessionFlag(active: boolean): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(ACTIVE_SESSION_KEY, active ? '1' : '0');
    }
  } catch {
    // ignore
  }
}

export async function syncSaveToCloud(
  saved: SavedCareer,
  keepalive = false
): Promise<boolean> {
  if (typeof fetch !== 'function') return false;
  const playerId = saved.profile?.playerId || getOrCreateAnonPlayerId();
  try {
    const res = await fetch('/api/save', {
      method: 'POST',
      keepalive,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ playerId, saveData: saved }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function fetchCloudSave(
  playerId: string
): Promise<SavedCareer | null> {
  if (typeof fetch !== 'function' || !playerId) return null;
  try {
    const res = await fetch(
      `/api/save?playerId=${encodeURIComponent(playerId)}`
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      ok?: boolean;
      found?: boolean;
      saveData?: unknown;
    };
    if (!data?.ok || !data.found || !data.saveData) return null;
    return migrateSavedCareer(data.saveData);
  } catch {
    return null;
  }
}
