import type {
  GameState,
  KathmanduStopId,
  Passenger,
  PassengerAppearance,
  PassengerArchetypeId,
  RecurringPassengerMemory,
  SeatPreference,
} from '../types';

export interface RecurringRegularDef {
  id: string;
  name: string;
  nepaliName: string;
  occupation: string;
  archetype: PassengerArchetypeId;
  preferredStops: readonly KathmanduStopId[];
  seatPreference: SeatPreference;
  appearance: PassengerAppearance;
  greetings: {
    first: string;
    familiar: string;
    friendly: string;
    wary: string;
  };
  storyBeats: readonly [string, string, string];
}

export const RECURRING_REGULARS: readonly RecurringRegularDef[] = [
  {
    id: 'reg_sita_teacher',
    name: 'Sita Miss',
    nepaliName: 'सीता मिस',
    occupation: 'Primary school teacher (Ratnapark)',
    archetype: 'mahila_office',
    preferredStops: ['kalanki', 'ratnapark'],
    seatPreference: 'window',
    appearance: {
      skin: '#d9a986',
      skinShadow: '#b88462',
      hair: '#221c19',
      hairStyle: 'bun',
      top: '#8c4b68',
      topShadow: '#6b364d',
      bottom: '#3a343d',
      accent: '#f2c879',
      hat: 'none',
      prop: 'glasses',
    },
    greetings: {
      first: 'नमस्ते भाइ, रत्नपार्क स्कूल पुग्नु छ।',
      familiar: 'फेरि भेटियो है भाइ! आज कक्षा छिटो छ।',
      friendly: 'तिमीको माइक्रो सधैँ समयमा पुग्छ, धन्यवाद है!',
      wary: 'भाइ, आज पैसा ठिक फिर्ता देऊ है।',
    },
    storyBeats: [
      'मेरो विद्यार्थीहरूको परीक्षा अर्को हप्ता सुरु हुँदैछ।',
      'विद्यार्थीहरू सबै पास भए भाइ! आज मिठाई बाँड्दैछु।',
      'तिमी पनि छिट्टै आफ्नै गाडीको चालक बन्नेछौ, मेरो आशिर्वाद छ।',
    ],
  },
  {
    id: 'reg_hari_bajey',
    name: 'Hari Bajey',
    nepaliName: 'हरि बाजे',
    occupation: 'Retired postal clerk (Teku)',
    archetype: 'buda_bajey',
    preferredStops: ['balkhu', 'teku', 'ratnapark'],
    seatPreference: 'front',
    appearance: {
      skin: '#cf9e7c',
      skinShadow: '#aa7a59',
      hair: '#d8d4ce',
      hairStyle: 'short',
      top: '#6e6556',
      topShadow: '#51493d',
      bottom: '#3d3933',
      accent: '#c24938',
      hat: 'topi',
      prop: 'cane',
    },
    greetings: {
      first: 'बाबु, अलि अगाडिको सिट खाली छ?',
      familiar: 'ओहो, तिमी नै रहेछौ! आराम छौ बाबु?',
      friendly: 'तिमी जस्तो सभ्य खलासी कमै भेटिन्छ बाबु।',
      wary: 'अस्ति अलि हतार गर्‍यौ बाबु, आज बिस्तारै है।',
    },
    storyBeats: [
      'नातिलाई कलंकीबाट किताब किनिदिन जान लागेको।',
      'नातिले आज टेकुबाट पहिलो तलब पायो बाबु, खुसी लाग्यो!',
      'मेरो पालामा ट्रलीबस थियो, अहिले तिमीहरूको माइक्रो रमाइलो छ।',
    ],
  },
  {
    id: 'reg_maya_tarkari',
    name: 'Maya Didi',
    nepaliName: 'माया दिदी',
    occupation: 'Balkhu tarkari vendor',
    archetype: 'tarkari_didi',
    preferredStops: ['balkhu', 'koteshwor'],
    seatPreference: 'back',
    appearance: {
      skin: '#d4a17d',
      skinShadow: '#b07e5b',
      hair: '#1e1917',
      hairStyle: 'bun',
      top: '#b8493c',
      topShadow: '#8d342a',
      bottom: '#455b47',
      accent: '#e8c468',
      hat: 'scarf',
      prop: 'basket',
    },
    greetings: {
      first: 'भाइ, डोको अलि भित्र राखिदेऊ न!',
      familiar: 'आज पनि बल्खुको ताजा साग बोकेर आएँ भाइ।',
      friendly: 'ल भाइ, आज तिम्रो लागि चिया खर्च छ है!',
      wary: 'भाइ, डोको नछुटाऊ है अस्ति जस्तो।',
    },
    storyBeats: [
      'बिहान चार बजे नै बल्खु बजार पुगेर तरकारी ल्याउँछु।',
      'आज कोटेश्वरमा सबै तरकारी छिट्टै बिक्यो भाइ!',
      'अब आफ्नै सानो पसल खोल्ने तयारी गर्दैछु, सबै तिम्रो गाडीकै भर।',
    ],
  },
  {
    id: 'reg_bibek_student',
    name: 'Bibek',
    nepaliName: 'विवेक',
    occupation: 'Engineering student (Pulchowk/Ratnapark)',
    archetype: 'college_boy',
    preferredStops: ['kalanki', 'balkhu', 'ratnapark'],
    seatPreference: 'window',
    appearance: {
      skin: '#ddb08c',
      skinShadow: '#b98b68',
      hair: '#1c1816',
      hairStyle: 'messy',
      top: '#3e6280',
      topShadow: '#2b475e',
      bottom: '#2c3138',
      accent: '#e2a34f',
      hat: 'none',
      prop: 'backpack',
    },
    greetings: {
      first: 'दाइ, स्टुडेन्ट कार्ड छ है!',
      familiar: 'ओइ दाइ! आज ल्याब क्लास छ, छिटो पुगिन्छ?',
      friendly: 'दाइको बस चढेपछि लेट हुँदैन कहिल्यै!',
      wary: 'दाइ आज त कार्ड छुट दिनुस् है।',
    },
    storyBeats: [
      'सेमेस्टरको प्रोजेक्ट बनाउँदैछु, रातभरि सुतेको छैन।',
      'प्रोजेक्ट पास भयो दाइ! अब अन्तिम परीक्षा मात्र बाँकी।',
      'इञ्जिनियर भएपछि पनि यही रुट बिर्सिन्न दाइ!',
    ],
  },
  {
    id: 'reg_pemba_lama',
    name: 'Pemba Lama',
    nepaliName: 'पेम्बा लामा',
    occupation: 'Monk from Swayambhu',
    archetype: 'lama_monk',
    preferredStops: ['kalanki', 'teku', 'koteshwor'],
    seatPreference: 'window',
    appearance: {
      skin: '#d9aa86',
      skinShadow: '#b48563',
      hair: '#222020',
      hairStyle: 'bald',
      top: '#8c2d2d',
      topShadow: '#691f1f',
      bottom: '#752222',
      accent: '#e6b148',
      hat: 'none',
      prop: 'beads',
    },
    greetings: {
      first: 'टासी देलेक भाइ, कोटेश्वरसम्म जाने हो।',
      familiar: 'फेरि शान्त यात्रा मिल्यो भाइ।',
      friendly: 'तिम्रो इमानदारी देखेर मन खुसी हुन्छ भाइ।',
      wary: 'सबैसँग धैर्य र इमानदारी राख है भाइ।',
    },
    storyBeats: [
      'आज बौद्धतिर पूजा छ, शान्त भएर जान पाउँ।',
      'पानी परे पनि काठमाडौंको बाटो रमाइलो लाग्छ।',
      'यात्रुको सेवा नै ठूलो धर्म हो भाइ, सधैँ यस्तै रहनू।',
    ],
  },
  {
    id: 'reg_anita_nurse',
    name: 'Anita Nurse',
    nepaliName: 'अनिता नर्स',
    occupation: 'Bir Hospital nurse (Ratnapark)',
    archetype: 'college_girl',
    preferredStops: ['koteshwor', 'ratnapark'],
    seatPreference: 'aisle',
    appearance: {
      skin: '#e0b492',
      skinShadow: '#bc906e',
      hair: '#1e1918',
      hairStyle: 'bob',
      top: '#477c82',
      topShadow: '#325b60',
      bottom: '#323a42',
      accent: '#f0ece1',
      hat: 'none',
      prop: 'briefcase',
    },
    greetings: {
      first: 'दाइ, वीर अस्पताल अगाडि रोकिदिनुस् है।',
      familiar: 'आज नाइट ड्युटी सकियो दाइ, धेरै थकाइ लाग्यो।',
      friendly: 'तिमीले सधैँ राम्ररी सिट मिलाइदिन्छौ, धन्यवाद!',
      wary: 'आज हतारमा छु दाइ, चाँडो पुर्‍याइदिनुस् है।',
    },
    storyBeats: [
      'अस्पतालमा आज धेरै बिरामी आएका थिए।',
      'हिजोको बिरामी निको भएर घर फर्कियो दाइ, सन्तोष लाग्यो!',
      'बिहानको कलंकी–रत्नपार्क बस नै मेरो दैनिक साथी हो।',
    ],
  },
];

export function getRegularDef(regularId: string): RecurringRegularDef | undefined {
  return RECURRING_REGULARS.find((r) => r.id === regularId);
}

export function getOrCreateRegularMemory(
  state: GameState,
  regularId: string
): RecurringPassengerMemory {
  if (!state.recurringMemory[regularId]) {
    state.recurringMemory[regularId] = {
      id: regularId,
      encounters: 0,
      relationship: 50,
      storyStage: 0,
      lastStopId: null,
      lastOutcome: null,
      rememberedTags: [],
    };
  }
  return state.recurringMemory[regularId];
}

/**
 * Deterministically selects an eligible recurring passenger for the current stop
 * if none of that regular is already onboard or waiting.
 */
export function pickRegularForStop(
  state: GameState,
  stopId: KathmanduStopId,
  seed: number
): RecurringRegularDef | null {
  const activeIds = new Set<string>();
  for (const p of state.passengers) {
    if (p.regularId) activeIds.add(p.regularId);
  }
  for (const c of state.curbCommuters) {
    if (c.regularId) activeIds.add(c.regularId);
  }

  const eligible = RECURRING_REGULARS.filter(
    (r) => !activeIds.has(r.id) && r.preferredStops.includes(stopId)
  );
  if (eligible.length === 0) return null;
  return eligible[Math.abs(seed) % eligible.length];
}

export function buildRegularGreeting(
  regular: RecurringRegularDef,
  memory: RecurringPassengerMemory
): string {
  if (memory.encounters === 0) return regular.greetings.first;
  if (memory.lastOutcome === 'shortchanged' || memory.relationship < 38) {
    return regular.greetings.wary;
  }
  // Surface unfolding story beat on milestone encounters
  if (memory.relationship >= 62 && memory.storyStage < regular.storyBeats.length) {
    return regular.storyBeats[memory.storyStage];
  }
  return memory.relationship >= 72 ? regular.greetings.friendly : regular.greetings.familiar;
}

export function recordRegularInteraction(
  state: GameState,
  passenger: Passenger,
  outcome: 'helpful' | 'honest' | 'shortchanged' | 'neutral',
  stopId: KathmanduStopId
): { storyAdvanced: boolean; bonusTip: number } {
  if (!passenger.regularId) return { storyAdvanced: false, bonusTip: 0 };
  const regular = getRegularDef(passenger.regularId);
  if (!regular) return { storyAdvanced: false, bonusTip: 0 };

  const mem = getOrCreateRegularMemory(state, passenger.regularId);
  mem.encounters += 1;
  mem.lastStopId = stopId;
  mem.lastOutcome = outcome;

  let delta = 0;
  let bonusTip = 0;
  if (outcome === 'helpful') {
    delta = 10;
    if (!mem.rememberedTags.includes('helped')) mem.rememberedTags.push('helped');
  } else if (outcome === 'honest') {
    delta = 6;
    if (mem.relationship >= 75) bonusTip = 5;
  } else if (outcome === 'shortchanged') {
    delta = -18;
    if (!mem.rememberedTags.includes('shortchanged')) mem.rememberedTags.push('shortchanged');
  } else {
    delta = 2;
  }

  mem.relationship = Math.max(0, Math.min(100, mem.relationship + delta));

  let storyAdvanced = false;
  const targetStage =
    mem.relationship >= 82 && mem.encounters >= 4
      ? 3
      : mem.relationship >= 68 && mem.encounters >= 2
        ? 2
        : mem.relationship >= 56 && mem.encounters >= 1
          ? 1
          : mem.storyStage;
  if (targetStage > mem.storyStage) {
    mem.storyStage = targetStage;
    storyAdvanced = true;
  }

  return { storyAdvanced, bonusTip };
}

export function countFriendlyRegulars(state: GameState): number {
  return Object.values(state.recurringMemory).filter((m) => m.relationship >= 70).length;
}
