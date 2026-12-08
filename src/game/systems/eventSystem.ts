import { getLocationByIndex } from '../data/kathmanduLocations';
import { KATHMANDU_STOPS } from '../data/routes';
import type {
  ActiveDynamicEvent,
  DynamicEventKind,
  DynamicEventSystemState,
  GameState,
} from '../types';
import { getRegularDef, recordRegularInteraction } from './recurringPassengers';

export function createInitialDynamicEventState(): DynamicEventSystemState {
  return {
    active: null,
    cooldown: 14,
    recentKinds: [],
    eventsResolved: 0,
    eventsCompletedByKind: {},
  };
}

function detRand(seed: number): number {
  const x = Math.sin(seed * 19.31 + 41.7) * 43758.5453;
  return x - Math.floor(x);
}

export const ALL_EVENT_KINDS: readonly DynamicEventKind[] = [
  'late_exam_student',
  'elderly_boarding_help',
  'forgotten_umbrella',
  'wrong_bus_rider',
  'insufficient_fare',
  'landmark_stop_request',
  'vendor_chiya_offer',
  'seat_disagreement',
  'heavy_bag_assist',
  'recurring_reunion',
];

function buildEventPayload(
  state: GameState,
  kind: DynamicEventKind,
  seq: number
): ActiveDynamicEvent | null {
  const stop = KATHMANDU_STOPS[state.currentStopIndex];
  const nextStop = KATHMANDU_STOPS[state.nextStopIndex];
  const activePax = state.passengers.filter((p) => p.state !== 'exiting');
  const firstPax = activePax[0] ?? null;

  switch (kind) {
    case 'late_exam_student': {
      const student =
        activePax.find((p) => p.isStudent || p.archetype === 'college_boy' || p.archetype === 'college_girl') ??
        firstPax;
      if (student) {
        student.speech = 'दाइ! मेरो परीक्षा छुट्न लाग्यो, छिटो पुग्छ?';
        student.speechTimer = 4.2;
        student.eventTag = kind;
      }
      return {
        id: `evt_${seq}`,
        kind,
        titleNepali: 'परीक्षामा ढिलो भएको विद्यार्थी',
        summary: `A student is rushing for an exam near ${nextStop.name}. Coordinate with the driver or reassure them.`,
        actionLabel: 'Signal Priority Run (+Rep)',
        secondaryActionLabel: 'Reassure Kindly',
        passengerId: student?.id ?? null,
        stopId: stop.id,
        timeRemaining: 16,
        maxDuration: 16,
        resolved: false,
        rewardCash: 15,
      };
    }

    case 'elderly_boarding_help': {
      const elder =
        activePax.find((p) => p.needsZone === 'buda' || p.needsZone === 'apanga') ?? firstPax;
      if (elder) {
        elder.speech = 'बाबु, अलि हात समातेर उकालिदेऊ न।';
        elder.speechTimer = 4.2;
        elder.eventTag = kind;
      }
      return {
        id: `evt_${seq}`,
        kind,
        titleNepali: 'ज्येष्ठ यात्रुलाई सहयोग',
        summary: 'An elderly passenger needs a steady hand & extra patience while getting settled.',
        actionLabel: 'Hold Door & Assist',
        secondaryActionLabel: 'Find Front Seat',
        passengerId: elder?.id ?? null,
        stopId: stop.id,
        timeRemaining: 16,
        maxDuration: 16,
        resolved: false,
        rewardCash: 10,
      };
    }

    case 'forgotten_umbrella': {
      return {
        id: `evt_${seq}`,
        kind,
        titleNepali: 'छुटेको छाता!',
        summary:
          state.weather === 'rain'
            ? 'A departing commuter left their umbrella right by the bus door in the rain!'
            : 'A passenger just forgot their umbrella on the back bench!',
        actionLabel: 'Call Out & Return Umbrella',
        secondaryActionLabel: 'Keep at Front Dash',
        passengerId: null,
        stopId: stop.id,
        timeRemaining: 14,
        maxDuration: 14,
        resolved: false,
        rewardCash: 25,
      };
    }

    case 'wrong_bus_rider': {
      const target =
        activePax.find((p) => !p.knowsDestination) ?? activePax[activePax.length - 1] ?? null;
      if (target) {
        target.wrongBus = true;
        target.speech = 'अरे! यो पाटन जाने बस होइन र?!';
        target.speechTimer = 4.2;
        target.eventTag = kind;
      }
      return {
        id: `evt_${seq}`,
        kind,
        titleNepali: 'गलत बसमा चढेको यात्रु',
        summary: 'A passenger realizes they wanted Patan/Lagankhel instead of Koteshwor.',
        actionLabel: 'Guide to Right Stop (No Charge)',
        secondaryActionLabel: 'Suggest Ratnapark Transfer',
        passengerId: target?.id ?? null,
        stopId: stop.id,
        timeRemaining: 16,
        maxDuration: 16,
        resolved: false,
        rewardCash: 10,
      };
    }

    case 'insufficient_fare': {
      const target = firstPax;
      if (target) {
        target.speech = 'भाइ, आज गोजीमा रू १५ मात्र रहेछ...';
        target.speechTimer = 4.2;
        target.eventTag = kind;
      }
      return {
        id: `evt_${seq}`,
        kind,
        titleNepali: 'भाडा अपुग',
        summary: 'A commuter is Rs. 10 short for their ride home today.',
        actionLabel: 'Let It Slide (+Reputation)',
        secondaryActionLabel: 'Collect Rs. 15 Politely',
        passengerId: target?.id ?? null,
        stopId: stop.id,
        timeRemaining: 15,
        maxDuration: 15,
        resolved: false,
        rewardCash: 15,
      };
    }

    case 'landmark_stop_request': {
      const target = activePax.find((p) => p.stopsRemaining >= 1) ?? firstPax;
      const landmark =
        stop.id === 'balkhu'
          ? 'बल्खु पुल नजिक'
          : stop.id === 'teku'
            ? 'टेकु दोभान अगाडि'
            : stop.id === 'ratnapark'
              ? 'घण्टाघर मोडमा'
              : `${nextStop.nepaliName} मोडमा`;
      if (target) {
        target.speech = `दाइ, ${landmark} अलिकति रोकिदिनुस् है!`;
        target.speechTimer = 4.2;
        target.eventTag = kind;
      }
      return {
        id: `evt_${seq}`,
        kind,
        titleNepali: 'चोक नजिकै रोक्ने अनुरोध',
        summary: `A rider asks for a quick drop right beside ${landmark}.`,
        actionLabel: 'Tell Driver to Pull Over',
        secondaryActionLabel: 'Promise Next Safe Bay',
        passengerId: target?.id ?? null,
        stopId: stop.id,
        timeRemaining: 15,
        maxDuration: 15,
        resolved: false,
        rewardCash: 15,
      };
    }

    case 'vendor_chiya_offer': {
      return {
        id: `evt_${seq}`,
        kind,
        titleNepali: 'बाटोको तातो चिया',
        summary: `A roadside vendor at ${stop.name} offers two cups of hot masala chiya for you and ${state.driver.name} (Rs. 20).`,
        actionLabel: 'Buy Chiya for Driver (Rs. 20)',
        secondaryActionLabel: 'Smile & Pass',
        passengerId: null,
        stopId: stop.id,
        timeRemaining: 14,
        maxDuration: 14,
        resolved: false,
        costCash: 20,
      };
    }

    case 'seat_disagreement': {
      const target =
        activePax.find((p) => p.sittingWrongSeat || p.needsSeatHelp) ?? firstPax;
      if (target) {
        target.speech = 'यो सिट त मैले पहिले लिएको हो नि!';
        target.speechTimer = 4.2;
        target.eventTag = kind;
      }
      return {
        id: `evt_${seq}`,
        kind,
        titleNepali: 'सिटको सानो विवाद',
        summary: 'Two passengers are debating a reserved window seat.',
        actionLabel: 'Mediate Calmly (+Rep & Trust)',
        secondaryActionLabel: 'Offer Front Bench',
        passengerId: target?.id ?? null,
        stopId: stop.id,
        timeRemaining: 15,
        maxDuration: 15,
        resolved: false,
        rewardCash: 15,
      };
    }

    case 'heavy_bag_assist': {
      const target =
        activePax.find((p) => p.archetype === 'tarkari_didi' || p.archetype === 'tourist_trekker') ??
        firstPax;
      if (target) {
        target.carryingHeavyBag = true;
        target.speech = 'भाइ, यो भारी झोला अलि छेउमा मिलाइदेऊ न।';
        target.speechTimer = 4.2;
        target.eventTag = kind;
      }
      return {
        id: `evt_${seq}`,
        kind,
        titleNepali: 'भारी झोला मिलाउने',
        summary: 'A rider is struggling with a heavy tarkari basket / duffel bag in the aisle.',
        actionLabel: 'Stow Safely by Door (+Rs. 20)',
        secondaryActionLabel: 'Clear Aisle Space',
        passengerId: target?.id ?? null,
        stopId: stop.id,
        timeRemaining: 15,
        maxDuration: 15,
        resolved: false,
        rewardCash: 20,
      };
    }

    case 'recurring_reunion': {
      const regularPax = activePax.find((p) => Boolean(p.regularId));
      const regDef = regularPax?.regularId ? getRegularDef(regularPax.regularId) : null;
      if (regularPax && regDef) {
        regularPax.speech = `ए भाइ! फेरि तिम्रै गाडीमा भेट भयो नि!`;
        regularPax.speechTimer = 4.2;
      }
      return {
        id: `evt_${seq}`,
        kind,
        titleNepali: 'चिनेको यात्रुसँग भेट',
        summary: regDef
          ? `${regDef.nepaliName} (${regDef.occupation}) recognizes you and asks how your route is going.`
          : 'A familiar daily commuter recognizes your microbus and waves warmly.',
        actionLabel: 'Chat Warmly (+Bond & Tip)',
        secondaryActionLabel: 'Offer Favorite Seat',
        passengerId: regularPax?.id ?? null,
        stopId: stop.id,
        timeRemaining: 15,
        maxDuration: 15,
        resolved: false,
        rewardCash: 20,
      };
    }
  }
}

export function triggerDynamicEvent(
  state: GameState,
  forcedKind?: DynamicEventKind
): ActiveDynamicEvent | null {
  if (state.dynamicEvents.active && !forcedKind) return null;

  state.nextSeq += 1;
  const seq = state.nextSeq;
  const loc = getLocationByIndex(state.currentStopIndex);
  const recent = new Set(state.dynamicEvents.recentKinds.slice(-4));

  let kind: DynamicEventKind;
  if (forcedKind) {
    kind = forcedKind;
  } else {
    // Prefer location-featured events + weather/regular relevance without repeating recent kinds
    const hasRegularAboard = state.passengers.some((p) => Boolean(p.regularId));
    const candidates: DynamicEventKind[] = [
      ...loc.featuredEvents,
      ...(state.weather === 'rain' ? (['forgotten_umbrella'] as DynamicEventKind[]) : []),
      ...(hasRegularAboard ? (['recurring_reunion'] as DynamicEventKind[]) : []),
      ...(state.atStop ? (['vendor_chiya_offer', 'elderly_boarding_help'] as DynamicEventKind[]) : []),
      ...ALL_EVENT_KINDS,
    ].filter((k) => !recent.has(k));

    const pool = candidates.length > 0 ? candidates : [...ALL_EVENT_KINDS];
    kind = pool[Math.floor(detRand(seq * 13 + state.currentStopIndex) * pool.length)];
  }

  const evt = buildEventPayload(state, kind, seq);
  if (!evt) return null;

  state.dynamicEvents.active = evt;
  state.dynamicEvents.recentKinds.push(kind);
  if (state.dynamicEvents.recentKinds.length > 6) {
    state.dynamicEvents.recentKinds.shift();
  }
  state.dynamicEvents.cooldown = 26 + Math.round(detRand(seq * 7) * 14);
  state.pendingSignals.push({ type: 'event_chime', payload: { kind } });
  return evt;
}

export function resolveDynamicEvent(
  state: GameState,
  choice: 'primary' | 'secondary'
): {
  ok: boolean;
  kind: DynamicEventKind | null;
  cashDelta: number;
  xpDelta: number;
  reputationDelta: number;
  summary: string;
} {
  const evt = state.dynamicEvents.active;
  if (!evt || evt.resolved) {
    return { ok: false, kind: null, cashDelta: 0, xpDelta: 0, reputationDelta: 0, summary: '' };
  }

  evt.resolved = true;
  const stop = KATHMANDU_STOPS[state.currentStopIndex];
  const pax = evt.passengerId
    ? state.passengers.find((p) => p.id === evt.passengerId)
    : null;

  let cashDelta = 0;
  let xpDelta = 24;
  let repDelta = 3;
  let khalasiLine = 'हुन्छ, म मिलाइदिन्छु!';
  let driverLine: string | null = null;
  let summary = 'Event resolved!';

  switch (evt.kind) {
    case 'vendor_chiya_offer':
      if (choice === 'primary' && state.cash >= (evt.costCash ?? 20)) {
        cashDelta = -(evt.costCash ?? 20);
        repDelta = 5;
        xpDelta = 30;
        state.driver.trust = Math.min(100, state.driver.trust + 8);
        state.driver.mood = 'happy';
        khalasiLine = 'गुरुजी, तातो चिया लिनुस्!';
        driverLine = 'ओहो! कस्तो मीठो चिया, धन्यवाद भाइ!';
        summary = 'Shared masala chiya with the driver (+8 Trust, +30 XP)';
      } else {
        xpDelta = 12;
        repDelta = 1;
        khalasiLine = 'अर्को चक्करमा पिउँला दाइ!';
        summary = 'Politely passed on chiya (+12 XP)';
      }
      break;

    case 'forgotten_umbrella':
      if (choice === 'primary') {
        cashDelta = 25;
        repDelta = 6;
        xpDelta = 32;
        khalasiLine = 'ओइ दाइ! छाता छुट्यो, लिनुस्!';
        driverLine = 'स्याबास भाइ, इमानदारी यही हो!';
        summary = 'Returned forgotten umbrella (+Rs. 25 tip, +6 Rep)';
      } else {
        xpDelta = 15;
        repDelta = 2;
        khalasiLine = 'अगाडि राखिदिन्छु, खोज्न आउलान्।';
        summary = 'Stored umbrella safely at the dash (+15 XP)';
      }
      break;

    case 'late_exam_student':
      if (choice === 'primary') {
        cashDelta = 15;
        repDelta = 5;
        xpDelta = 28;
        khalasiLine = 'गुरुजी, भाइको परीक्षा छ, अलि छिटो जाऔँ है!';
        driverLine = 'ढुक्क होऊ भाइ, समयमै पुर्‍याइदिन्छु!';
        summary = 'Coordinated priority run for exam student (+Rs. 15, +5 Rep)';
      } else {
        cashDelta = 10;
        repDelta = 3;
        xpDelta = 22;
        khalasiLine = 'आत्तिनु पर्दैन भाइ, समयमै पुग्छौँ।';
        summary = 'Reassured the nervous student (+Rs. 10, +3 Rep)';
      }
      break;

    case 'insufficient_fare':
      if (choice === 'primary') {
        cashDelta = 0;
        repDelta = 7;
        xpDelta = 30;
        khalasiLine = 'ठिकै छ दाइ, आज नदिनुस्।';
        summary = 'Showed kindness to short-on-cash rider (+7 Rep, +30 XP)';
      } else {
        cashDelta = 15;
        repDelta = 2;
        xpDelta = 20;
        khalasiLine = 'जति छ त्यति दिनुस् दाइ, पुग्छ।';
        summary = 'Accepted Rs. 15 politely (+Rs. 15, +20 XP)';
      }
      break;

    case 'wrong_bus_rider':
      if (choice === 'primary') {
        repDelta = 6;
        xpDelta = 28;
        if (pax) {
          pax.knowsDestination = true;
          pax.wrongBus = false;
        }
        khalasiLine = 'आत्तिनु पर्दैन, अर्को चोकमा पाटनको बस देखाइदिन्छु।';
        summary = 'Guided wrong-bus rider without overcharging (+6 Rep, +28 XP)';
      } else {
        cashDelta = 15;
        repDelta = 3;
        xpDelta = 22;
        khalasiLine = 'रत्नपार्कबाट सिधा पाटन जाने बस पाउनुहुन्छ।';
        summary = 'Explained Ratnapark transfer (+Rs. 15, +22 XP)';
      }
      break;

    default:
      cashDelta = choice === 'primary' ? evt.rewardCash ?? 15 : 10;
      repDelta = choice === 'primary' ? 5 : 3;
      xpDelta = choice === 'primary' ? 28 : 20;
      khalasiLine =
        evt.kind === 'heavy_bag_assist'
          ? 'झोला सुरक्षित राखिदिएँ, ढुक्क बस्नुस्।'
          : evt.kind === 'seat_disagreement'
            ? 'सबै मिलौँ न, आरक्षित सिटमा प्राथमिकता दिऔँ।'
            : evt.kind === 'elderly_boarding_help'
              ? 'बिस्तारै बस्नुस् हजुर, म छु नि।'
              : evt.kind === 'landmark_stop_request'
                ? 'हुन्छ गुरुजी, मोडमा अलि साइड लगाउनुस् है।'
                : 'फेरि भेटेर खुसी लाग्यो!';
      summary = `${evt.titleNepali} handled (+Rs. ${cashDelta}, +${xpDelta} XP)`;
      break;
  }

  if (cashDelta !== 0) {
    state.cash = Math.max(0, state.cash + cashDelta);
    if (cashDelta > 0) {
      state.lifetimeEarned += cashDelta;
      state.journeyLedger.bonusEarned += cashDelta;
    }
  }
  state.honestyScore = Math.max(0, Math.min(100, state.honestyScore + repDelta));
  state.driver.trust = Math.max(0, Math.min(100, state.driver.trust + Math.ceil(repDelta / 2)));
  state.career.xp += xpDelta;
  state.journeyLedger.eventsHandled += 1;

  state.khalasiSpeech = khalasiLine;
  state.khalasiSpeechTimer = 2.8;
  if (driverLine) {
    state.driver.speech = driverLine;
    state.driver.speechTimer = 3.2;
  }
  if (pax) {
    pax.mood = 'happy';
    pax.speech = 'धेरै धन्यवाद भाइ!';
    pax.speechTimer = 2.6;
    if (pax.regularId) {
      recordRegularInteraction(state, pax, 'helpful', stop.id);
    }
  }

  state.dynamicEvents.eventsResolved += 1;
  state.dynamicEvents.eventsCompletedByKind[evt.kind] =
    (state.dynamicEvents.eventsCompletedByKind[evt.kind] ?? 0) + 1;
  state.dynamicEvents.active = null;
  state.pendingSignals.push({ type: 'help_chime' });

  return {
    ok: true,
    kind: evt.kind,
    cashDelta,
    xpDelta,
    reputationDelta: repDelta,
    summary,
  };
}

export function stepDynamicEvents(state: GameState, dt: number): void {
  if (state.phase !== 'PLAYING' || state.paused) return;
  const sys = state.dynamicEvents;

  if (sys.active) {
    sys.active.timeRemaining = Math.max(0, sys.active.timeRemaining - dt);
    if (sys.active.timeRemaining <= 0) {
      // Expire gently without harsh punishment
      sys.active = null;
    }
    return;
  }

  sys.cooldown = Math.max(0, sys.cooldown - dt);
  if (sys.cooldown <= 0 && state.passengers.length > 0) {
    triggerDynamicEvent(state);
  }
}
