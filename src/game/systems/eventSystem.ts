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
  'traffic_police_check',
  'rival_microbus_race',
  'pickpocket_alert',
  'drunk_uncle_mahila',
  'tourist_foreign_cash',
  'tarkari_sack_aisle',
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

    case 'traffic_police_check': {
      const standingCount = activePax.filter((p) => p.slotId?.startsWith('st_')).length;
      const fineAmt = standingCount >= 2 || state.doorOpen > 0.3 ? 500 : 350;
      state.driver.speech = 'ए भाइ! अगाडि ट्राफिक दाइ छ — ढोका लगाऊ!';
      state.driver.speechTimer = 4.0;
      return {
        id: `evt_${seq}`,
        kind,
        titleNepali: 'ट्राफिक दाइ चेकिङ!',
        summary: `Traffic police checkpoint ahead at ${nextStop.name}! Close the door & quiet the cabin in 6s or eat a Rs. ${fineAmt} challan!`,
        actionLabel: 'Close Door & Quiet Cabin!',
        secondaryActionLabel: 'Risk It (Skip)',
        passengerId: null,
        stopId: stop.id,
        timeRemaining: 6.5,
        maxDuration: 6.5,
        resolved: false,
        rewardCash: 45,
        costCash: fineAmt,
        urgent: true,
      };
    }

    case 'rival_microbus_race': {
      state.driver.speech = 'ओइ! अर्को माइक्रोले यात्रु लैजान लाग्यो, छिटो कराऊ!';
      state.driver.speechTimer = 4.0;
      return {
        id: `evt_${seq}`,
        kind,
        titleNepali: 'प्रतिस्पर्धी माइक्रो रेस!',
        summary: `A rival microbus is racing you to ${nextStop.name} to steal the curb crowd! Shout out stops 3× (tap or press C) to win the crowd!`,
        actionLabel: 'Shout Route! (0/3)',
        secondaryActionLabel: 'Let Them Go',
        passengerId: null,
        stopId: stop.id,
        timeRemaining: 7.5,
        maxDuration: 7.5,
        resolved: false,
        rewardCash: 55,
        urgent: true,
        shoutCount: 0,
        shoutTarget: 3,
      };
    }

    case 'pickpocket_alert': {
      const suspect = activePax.find((p) => p.isEvader) ?? firstPax;
      if (suspect) {
        suspect.speech = 'म यहीँ झर्छु है...';
        suspect.speechTimer = 3.5;
      }
      return {
        id: `evt_${seq}`,
        kind,
        titleNepali: 'भाग्ने यात्रु / पकेटमार!',
        summary: 'A sneaky passenger is trying to slip out without paying & eyeing a bag near the door! Stop them before they bolt!',
        actionLabel: 'Catch Red-Handed! (+Rs. 55)',
        secondaryActionLabel: 'Warn Cabin',
        passengerId: suspect?.id ?? null,
        stopId: stop.id,
        timeRemaining: 6.5,
        maxDuration: 6.5,
        resolved: false,
        rewardCash: 55,
        urgent: true,
      };
    }

    case 'drunk_uncle_mahila': {
      return {
        id: `evt_${seq}`,
        kind,
        titleNepali: 'महिला सिटमा जँड्याहा काका!',
        summary: 'A tipsy uncle refuses to vacate a reserved Mahila seat and is arguing loudly with everyone.',
        actionLabel: 'Persuade Calmly with Driver (+Rep)',
        secondaryActionLabel: 'Move Him to Rear Standing (+Rs. 30)',
        passengerId: firstPax?.id ?? null,
        stopId: stop.id,
        timeRemaining: 14,
        maxDuration: 14,
        resolved: false,
        rewardCash: 30,
      };
    }

    case 'tourist_foreign_cash': {
      return {
        id: `evt_${seq}`,
        kind,
        titleNepali: 'विदेशी पर्यटक — डलर नोट!',
        summary: 'A backpacker near Ratnapark tries to pay their microbus fare with a crisp US $1 bill.',
        actionLabel: 'Explain Nepali Rs. Warmly (+Rs. 40 & Rep)',
        secondaryActionLabel: 'Keep the $1 Note (+Rs. 95 Risky)',
        passengerId: firstPax?.id ?? null,
        stopId: stop.id,
        timeRemaining: 14,
        maxDuration: 14,
        resolved: false,
        rewardCash: 40,
      };
    }

    case 'tarkari_sack_aisle': {
      return {
        id: `evt_${seq}`,
        kind,
        titleNepali: 'कालिमाटीको तरकारी बोरा!',
        summary: 'A Kalimati vendor loaded a massive sack of potatoes & cauliflower right in the middle of the aisle!',
        actionLabel: 'Lift to Roof Rack (-15 Voice, +Rs. 60)',
        secondaryActionLabel: 'Charge Luggage Fare (+Rs. 35)',
        passengerId: firstPax?.id ?? null,
        stopId: stop.id,
        timeRemaining: 15,
        maxDuration: 15,
        resolved: false,
        rewardCash: 60,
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
    // Prefer chaotic Kathmandu rush & drama events + location-featured events without repeating recent kinds
    const hasRegularAboard = state.passengers.some((p) => Boolean(p.regularId));
    const rushPool: DynamicEventKind[] = [
      'traffic_police_check',
      'rival_microbus_race',
      'pickpocket_alert',
      'drunk_uncle_mahila',
      'tourist_foreign_cash',
      'tarkari_sack_aisle',
    ];
    const candidates: DynamicEventKind[] = [
      ...rushPool,
      ...rushPool,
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
  state.dynamicEvents.cooldown = 18 + Math.round(detRand(seq * 7) * 10);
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

  // Multi-shout showdown for rival_microbus_race: requires 3 shouts to win!
  if (evt.kind === 'rival_microbus_race' && choice === 'primary') {
    const target = evt.shoutTarget ?? 3;
    const nextCount = (evt.shoutCount ?? 0) + 1;
    state.voiceStamina = Math.max(0, state.voiceStamina - 8);
    evt.shoutCount = nextCount;
    const nextStop = KATHMANDU_STOPS[state.nextStopIndex];
    state.khalasiSpeech = `${nextStop.nepaliName}! ${nextStop.nepaliName}! छिटो चढ्नुस्! (${nextCount}/${target})`;
    state.khalasiSpeechTimer = 1.6;
    state.pendingSignals.push({ type: 'call_rider' });

    if (nextCount < target) {
      evt.actionLabel = `Shout Route! (${nextCount}/${target})`;
      return {
        ok: true,
        kind: evt.kind,
        cashDelta: 0,
        xpDelta: 0,
        reputationDelta: 0,
        summary: `Shout ${nextCount}/${target}!`,
      };
    }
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
        state.voiceStamina = 100;
        state.chiyaBoostTimer = Math.max(state.chiyaBoostTimer, 30);
        state.driver.trust = Math.min(100, state.driver.trust + 8);
        state.driver.mood = 'happy';
        khalasiLine = 'गुरुजी, तातो चिया लिनुस्!';
        driverLine = 'ओहो! कस्तो मीठो चिया, धन्यवाद भाइ!';
        summary = 'Shared masala chiya with driver (+8 Trust, 100% Voice, +30 XP)';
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

    case 'traffic_police_check':
      if (choice === 'primary') {
        state.doorOpen = 0;
        cashDelta = 45;
        repDelta = 5;
        xpDelta = 36;
        state.comboStreak += 1;
        state.comboTimer = 20;
        khalasiLine = 'सबै सिटमा बस्नुस् है! ढोका बन्द भयो, नमस्कार ट्राफिक दाइ!';
        driverLine = 'स्याबास भाइ! चिट बच्यो!';
        summary = 'Passed Traffic Police check cleanly! (+Rs. 45, +Combo)';
      } else {
        const fine = evt.costCash ?? 350;
        cashDelta = -fine;
        repDelta = -6;
        xpDelta = 5;
        state.comboStreak = 0;
        state.comboTimer = 0;
        state.shakeTrauma = Math.min(1, state.shakeTrauma + 0.55);
        khalasiLine = `लौ बर्बाद! रू ${fine} चिट काट्यो!`;
        driverLine = 'भनेको मानिनस् नि भाइ!';
        summary = `Fined Rs. ${fine} by Traffic Police!`;
      }
      break;

    case 'rival_microbus_race':
      if (choice === 'primary') {
        cashDelta = 55;
        repDelta = 5;
        xpDelta = 38;
        state.comboStreak += 1;
        state.comboTimer = 20;
        khalasiLine = 'जितिहालियो नि गुरुजी! सबै यात्रु हाम्रै गाडीमा!';
        driverLine = 'हाहा! त्यो अर्को माइक्रो पछि पर्‍यो!';
        summary = 'Beat the rival microbus! (+Rs. 55 hustle bonus, +Combo)';
      } else {
        cashDelta = 0;
        repDelta = 0;
        xpDelta = 10;
        state.comboStreak = 0;
        state.comboTimer = 0;
        khalasiLine = 'जान देऊ गुरुजी, अर्को स्टपमा लिउँला।';
        summary = 'Let the rival microbus pass.';
      }
      break;

    case 'pickpocket_alert':
      if (choice === 'primary') {
        cashDelta = 55;
        repDelta = 7;
        xpDelta = 40;
        state.comboStreak += 1;
        state.comboTimer = 20;
        khalasiLine = 'ओइ! कहाँ भाग्न खोज्या? भाडा निकाल्!';
        driverLine = 'ठीक गरिस् भाइ! यात्रुको सामान बच्यो!';
        summary = 'Caught fare evader/pickpocket red-handed! (+Rs. 55 Hero Tip, +7 Rep)';
      } else {
        cashDelta = 15;
        repDelta = 3;
        xpDelta = 22;
        khalasiLine = 'सबैले आफ्नो झोला र खल्ती ध्यान दिनुहोला है!';
        summary = 'Warned the cabin in time (+Rs. 15, +3 Rep)';
      }
      break;

    case 'drunk_uncle_mahila':
      if (choice === 'primary') {
        cashDelta = 25;
        repDelta = 8;
        xpDelta = 34;
        state.comboStreak += 1;
        state.comboTimer = 20;
        khalasiLine = 'काका, यो महिला सिट हो, पछाडि बस्नुस् न मायाले!';
        driverLine = 'राम्रो मिलाइस् भाइ, झगडा भएन।';
        summary = 'Defused drunk uncle politely (+Rs. 25, +8 Rep)';
      } else {
        cashDelta = 35;
        repDelta = 4;
        xpDelta = 28;
        state.comboStreak += 1;
        state.comboTimer = 20;
        khalasiLine = 'काका उठ्नुस्, महिला सिट खाली गर्नुस्!';
        summary = 'Cleared Mahila seat firmly (+Rs. 35, +4 Rep)';
      }
      break;

    case 'tourist_foreign_cash':
      if (choice === 'primary') {
        cashDelta = 40;
        repDelta = 7;
        xpDelta = 32;
        state.comboStreak += 1;
        state.comboTimer = 20;
        khalasiLine = 'Nepali rupees please! Namaste, welcome to Kathmandu!';
        summary = 'Helped tourist warmly (+Rs. 40 tip, +7 Rep)';
      } else {
        const lucky = detRand(state.nextSeq * 17) > 0.35;
        cashDelta = lucky ? 95 : 15;
        repDelta = lucky ? 1 : -3;
        xpDelta = 25;
        khalasiLine = lucky
          ? 'वाह! डलर त ठमेलमा साट्दा राम्रै आउँछ!'
          : 'ए यो त पुरानो च्यातिएको नोट रहेछ!';
        summary = lucky
          ? 'Exchanged tourist $1 bill for Rs. 95!'
          : 'Torn bill barely exchanged for Rs. 15!';
      }
      break;

    case 'tarkari_sack_aisle':
      if (choice === 'primary') {
        state.voiceStamina = Math.max(0, state.voiceStamina - 15);
        cashDelta = 60;
        repDelta = 6;
        xpDelta = 36;
        state.comboStreak += 1;
        state.comboTimer = 20;
        khalasiLine = 'आन्टी, म छतमा राखिदिन्छु — बाटो खुल्ला भयो!';
        summary = 'Lifted tarkari sack to roof rack (-15 Stamina, +Rs. 60 tip)';
      } else {
        cashDelta = 35;
        repDelta = 1;
        xpDelta = 20;
        khalasiLine = 'आन्टी, ठूलो बोराको अलग्गै रू ३५ लाग्छ है।';
        summary = 'Charged extra luggage fare (+Rs. 35)';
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
      const expired = sys.active;
      sys.active = null;
      if (expired.kind === 'traffic_police_check') {
        const fine = expired.costCash ?? 350;
        state.cash = Math.max(0, state.cash - fine);
        state.honestyScore = Math.max(0, state.honestyScore - 6);
        state.comboStreak = 0;
        state.comboTimer = 0;
        state.shakeTrauma = Math.min(1, state.shakeTrauma + 0.55);
        state.driver.speech = `लौ बर्बाद! ट्राफिक दाइले रू ${fine} चिट काटिदियो!`;
        state.driver.speechTimer = 3.6;
      } else if (expired.kind === 'pickpocket_alert') {
        state.honestyScore = Math.max(0, state.honestyScore - 5);
        state.comboStreak = 0;
        state.comboTimer = 0;
        state.khalasiSpeech = 'ओइ! भाडा नतिरी भाग्यो!';
        state.khalasiSpeechTimer = 2.8;
      } else if (expired.kind === 'rival_microbus_race') {
        state.comboStreak = 0;
        state.comboTimer = 0;
        state.khalasiSpeech = 'अर्को माइक्रोले यात्रु लग्यो यार!';
        state.khalasiSpeechTimer = 2.6;
      }
    }
    return;
  }

  sys.cooldown = Math.max(0, sys.cooldown - dt);
  if (sys.cooldown <= 0 && state.passengers.length > 0) {
    triggerDynamicEvent(state);
  }
}
