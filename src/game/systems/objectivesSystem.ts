import type { AchievementId, GameState, ObjectiveProgress } from '../types';
import { getTotalUpgradeLevels } from './garageSystem';
import { countFriendlyRegulars } from './recurringPassengers';

export interface AchievementDef {
  id: AchievementId;
  title: string;
  nepaliTitle: string;
  description: string;
  rewardCash: number;
  rewardXp: number;
}

export const ACHIEVEMENT_DEFS: readonly AchievementDef[] = [
  {
    id: 'first_fare',
    title: 'First Fare Collected',
    nepaliTitle: 'पहिलो भाडा संकलन',
    description: 'Collect your very first microbus fare on the Kathmandu corridor.',
    rewardCash: 40,
    rewardXp: 25,
  },
  {
    id: 'honest_conductor',
    title: 'Honest Khalasi',
    nepaliTitle: 'इमानदार खलासी',
    description: 'Reach 88+ Honesty Score with at least 10 fares collected.',
    rewardCash: 120,
    rewardXp: 60,
  },
  {
    id: 'kalanki_to_koteshwor',
    title: 'Full Corridor Loop',
    nepaliTitle: 'कलंकी–कोटेश्वर चक्कर',
    description: 'Complete a full loop through Kalanki, Balkhu, Teku, Ratnapark & Koteshwor.',
    rewardCash: 150,
    rewardXp: 75,
  },
  {
    id: 'seat_guardian',
    title: 'Reserved Seat Guardian',
    nepaliTitle: 'आरक्षित सिट संरक्षक',
    description: 'Arrange reserved seats for priority passengers 5 times.',
    rewardCash: 100,
    rewardXp: 55,
  },
  {
    id: 'kathmandu_friend',
    title: 'Familiar Face',
    nepaliTitle: 'चिनजानको साथी',
    description: 'Build a strong bond (70+) with 2 recurring Kathmandu regulars.',
    rewardCash: 140,
    rewardXp: 70,
  },
  {
    id: 'monsoon_rider',
    title: 'Monsoon Shift',
    nepaliTitle: 'बर्खाको यात्रा',
    description: 'Serve passengers through Kathmandu monsoon rain.',
    rewardCash: 90,
    rewardXp: 50,
  },
  {
    id: 'night_shift',
    title: 'Evening & Night Corridor',
    nepaliTitle: 'साँझको सेवा',
    description: 'Operate a shift during Evening or Night lights in Kathmandu.',
    rewardCash: 90,
    rewardXp: 50,
  },
  {
    id: 'event_helper',
    title: 'Helpful Hand',
    nepaliTitle: 'सहयोगी हात',
    description: 'Resolve 3 dynamic Kathmandu passenger events.',
    rewardCash: 130,
    rewardXp: 65,
  },
  {
    id: 'upgrade_enthusiast',
    title: 'Workshop Regular',
    nepaliTitle: 'ग्यारेज सुधार',
    description: 'Install 3 mechanical or interior upgrades in the Garage.',
    rewardCash: 180,
    rewardXp: 80,
  },
  {
    id: 'driver_license_earned',
    title: 'Licensed Driver',
    nepaliTitle: 'लाइसेन्स प्राप्त',
    description: 'Earn your official Kathmandu public-transport Driving License.',
    rewardCash: 250,
    rewardXp: 120,
  },
  {
    id: 'behind_the_wheel',
    title: 'Behind the Wheel',
    nepaliTitle: 'स्टियरिङ समात्यो',
    description: 'Complete 3 smooth stops while driving in Driver Mode.',
    rewardCash: 220,
    rewardXp: 110,
  },
  {
    id: 'bus_owner',
    title: 'Valley Bus Operator',
    nepaliTitle: 'बस सञ्चालक',
    description: 'Purchase and operate your own Kathmandu microbus.',
    rewardCash: 500,
    rewardXp: 200,
  },
];

export function getDateKey(now = new Date()): string {
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getWeekKey(now = new Date()): string {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

function hashSeed(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

const DAILY_POOL: Omit<ObjectiveProgress, 'id' | 'progress' | 'claimed'>[] = [
  {
    title: 'Collect 8 passenger fares',
    nepaliTitle: '८ यात्रुको भाडा संकलन',
    kind: 'collect_fares',
    target: 8,
    rewardCash: 80,
    rewardXp: 45,
  },
  {
    title: 'Give exact honest change 5 times',
    nepaliTitle: '५ पटक इमानदारीपूर्वक फिर्ता',
    kind: 'honest_fares',
    target: 5,
    rewardCash: 95,
    rewardXp: 55,
  },
  {
    title: 'Handle 2 Kathmandu roadside events',
    nepaliTitle: '२ यात्रु घटना समाधान',
    kind: 'resolve_events',
    target: 2,
    rewardCash: 100,
    rewardXp: 60,
  },
  {
    title: 'Arrange 2 reserved priority seats',
    nepaliTitle: '२ आरक्षित सिट मिलाउने',
    kind: 'seat_matches',
    target: 2,
    rewardCash: 85,
    rewardXp: 50,
  },
  {
    title: 'Complete 6 passenger journeys',
    nepaliTitle: '६ यात्रुको यात्रा पूरा',
    kind: 'complete_journeys',
    target: 6,
    rewardCash: 90,
    rewardXp: 50,
  },
];

export function generateDailyObjectives(dateKey: string): ObjectiveProgress[] {
  const seed = hashSeed(`daily_${dateKey}`);
  const picked: ObjectiveProgress[] = [];
  for (let i = 0; i < 3; i++) {
    const idx = (seed + i * 2) % DAILY_POOL.length;
    const tpl = DAILY_POOL[idx];
    picked.push({
      ...tpl,
      id: `daily_${dateKey}_${i}`,
      progress: 0,
      claimed: false,
    });
  }
  return picked;
}

export function generateWeeklyChallenges(weekKey: string): ObjectiveProgress[] {
  return [
    {
      id: `wk_${weekKey}_fares`,
      title: 'Weekly Rush: Collect 30 fares',
      nepaliTitle: 'साप्ताहिक लक्ष्य: ३० भाडा',
      kind: 'collect_fares',
      target: 30,
      progress: 0,
      rewardCash: 320,
      rewardXp: 140,
      claimed: false,
    },
    {
      id: `wk_${weekKey}_earnings`,
      title: 'Weekly Ledger: Earn Rs. 1,500',
      nepaliTitle: 'साप्ताहिक आम्दानी: रू १,५००',
      kind: 'earn_cash',
      target: 1500,
      progress: 0,
      rewardCash: 360,
      rewardXp: 160,
      claimed: false,
    },
    {
      id: `wk_${weekKey}_events`,
      title: 'Community Helper: Resolve 6 events',
      nepaliTitle: 'समुदाय सहयोग: ६ घटना समाधान',
      kind: 'resolve_events',
      target: 6,
      progress: 0,
      rewardCash: 280,
      rewardXp: 130,
      claimed: false,
    },
  ];
}

export function recordObjectiveMetric(
  state: GameState,
  kind: ObjectiveProgress['kind'],
  delta: number
): void {
  if (delta <= 0) return;
  const lists = [state.dailyObjectives, state.weeklyChallenges];
  for (const list of lists) {
    for (const obj of list) {
      if (obj.kind === kind && !obj.claimed) {
        obj.progress = Math.min(obj.target, obj.progress + delta);
      }
    }
  }
}

export function claimObjectiveReward(
  state: GameState,
  objectiveId: string
): { ok: boolean; cash: number; xp: number } {
  const all = [...state.dailyObjectives, ...state.weeklyChallenges];
  const obj = all.find((o) => o.id === objectiveId);
  if (!obj || obj.claimed || obj.progress < obj.target) {
    return { ok: false, cash: 0, xp: 0 };
  }
  obj.claimed = true;
  state.cash += obj.rewardCash;
  state.lifetimeEarned += obj.rewardCash;
  state.career.xp += obj.rewardXp;
  state.pendingSignals.push({ type: 'help_chime' });
  return { ok: true, cash: obj.rewardCash, xp: obj.rewardXp };
}

export function evaluateAchievements(state: GameState): AchievementId[] {
  const unlocked = new Set<AchievementId>(state.achievements);
  const newlyUnlocked: AchievementId[] = [];

  const check = (id: AchievementId, condition: boolean) => {
    if (!unlocked.has(id) && condition) {
      unlocked.add(id);
      newlyUnlocked.push(id);
      const def = ACHIEVEMENT_DEFS.find((a) => a.id === id);
      if (def) {
        state.career.xp += def.rewardXp;
        state.recentAchievementBanner = {
          id,
          title: `${def.nepaliTitle} · ${def.title}`,
          timer: 4.5,
        };
        state.pendingSignals.push({ type: 'achievement_unlock', payload: { id } });
      }
    }
  };

  check('first_fare', state.totalFaresCollected >= 1);
  check('honest_conductor', state.honestyScore >= 88 && state.totalFaresCollected >= 10);
  check('kalanki_to_koteshwor', state.lapsCompleted >= 1 || state.career.routeLoopsCompleted >= 1);
  check('seat_guardian', state.totalSeatsMatched >= 5);
  check('kathmandu_friend', countFriendlyRegulars(state) >= 2);
  check('monsoon_rider', state.weather === 'rain' && state.totalFaresCollected >= 1);
  check(
    'night_shift',
    (state.timeOfDay === 'evening' || state.timeOfDay === 'night') && state.totalFaresCollected >= 1
  );
  check('event_helper', state.dynamicEvents.eventsResolved >= 3);
  check('upgrade_enthusiast', getTotalUpgradeLevels(state.upgrades) >= 3);
  check('driver_license_earned', state.hasLicense);
  check('behind_the_wheel', state.career.training.smoothStops >= 3);
  check('bus_owner', state.ownsBus);

  if (newlyUnlocked.length > 0) {
    state.achievements = Array.from(unlocked);
  }
  return newlyUnlocked;
}
