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

export function createDefaultProfile(): PlayerProfile {
  const rand = Math.random().toString(36).slice(2, 10);
  return {
    playerId: `plr_${rand}${Date.now().toString(36).slice(-4)}`,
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
    career: parsed.career
      ? {
          ...defaultCareer,
          ...parsed.career,
          training: { ...defaultCareer.training, ...(parsed.career.training ?? {}) },
        }
      : defaultCareer,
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
