import type {
  DynamicEventKind,
  KathmanduStopId,
  PassengerArchetypeId,
  TrafficCongestionLevel,
} from '../types';

export interface KathmanduLocationProfile {
  id: KathmanduStopId;
  name: string;
  nepaliName: string;
  devanagariBoard: string;
  subtitle: string;
  /** Architectural & atmosphere styling */
  buildingPalette: readonly string[];
  accentColor: string;
  signTexts: readonly string[];
  landmarkKind:
    | 'kalanki_underpass'
    | 'balkhu_river_bridge'
    | 'teku_workshops'
    | 'ratnapark_ghantaghar'
    | 'koteshwor_junction';
  /** Grounded gameplay differences */
  demand: number; // 4..7
  baseFare: number;
  commuterRushMultiplier: number; // affects pedestrian spawn cadence & waving urgency
  trafficBias: TrafficCongestionLevel;
  overtakeLikelihood: number; // 0..1
  shortTripBias: number; // 0..1 (higher = more 1-2 stop riders, e.g., Teku/Ratnapark)
  /** Destination weighting toward other stop indices [kalanki, balkhu, teku, ratnapark, koteshwor] */
  destinationWeights: readonly [number, number, number, number, number];
  /** Archetypes more commonly found at this location */
  featuredArchetypes: readonly PassengerArchetypeId[];
  /** Events with higher natural probability here */
  featuredEvents: readonly DynamicEventKind[];
  /** Ambient soundscape tuning */
  ambience: {
    crowdLevel: number; // 0..1
    hornFrequency: number; // 0..1
    riverHum: number; // 0..1 (Balkhu!)
    workshopClang: number; // 0..1 (Teku!)
  };
}

export const KATHMANDU_LOCATIONS: Record<KathmanduStopId, KathmanduLocationProfile> = {
  kalanki: {
    id: 'kalanki',
    name: 'Kalanki',
    nepaliName: 'कलंकी',
    devanagariBoard: 'कलंकी चोक · रिङरोड',
    subtitle: 'Major western junction & microbus queue',
    buildingPalette: ['#c9a984', '#b89474', '#ccb292', '#a88469'],
    accentColor: '#c45b3b',
    signTexts: ['कलंकी चोक', 'यातायात टिकट', 'होटल हिमाल', 'किराना पसल', 'चिया नास्ता'],
    landmarkKind: 'kalanki_underpass',
    demand: 6,
    baseFare: 25,
    commuterRushMultiplier: 1.25,
    trafficBias: 'heavy',
    overtakeLikelihood: 0.72,
    shortTripBias: 0.25,
    destinationWeights: [0.05, 0.22, 0.2, 0.33, 0.2],
    featuredArchetypes: [
      'office_dai',
      'college_boy',
      'mahila_office',
      'tourist_trekker',
      'buda_bajey',
    ],
    featuredEvents: ['late_exam_student', 'heavy_bag_assist', 'wrong_bus_rider'],
    ambience: { crowdLevel: 0.85, hornFrequency: 0.8, riverHum: 0.0, workshopClang: 0.1 },
  },
  balkhu: {
    id: 'balkhu',
    name: 'Balkhu',
    nepaliName: 'बल्खु',
    devanagariBoard: 'बल्खु पुल · तरकारी बजार',
    subtitle: 'Balkhu Khola bridge & roadside tarkari market',
    buildingPalette: ['#c6aa88', '#b79776', '#a88c6c', '#c29f79'],
    accentColor: '#3f7a61',
    signTexts: ['बल्खु तरकारी बजार', 'ताजा फलफूल', 'चिया खाजा घर', 'बल्खु पुल', 'दुध डेरी'],
    landmarkKind: 'balkhu_river_bridge',
    demand: 5,
    baseFare: 25,
    commuterRushMultiplier: 1.05,
    trafficBias: 'moderate',
    overtakeLikelihood: 0.52,
    shortTripBias: 0.35,
    destinationWeights: [0.18, 0.05, 0.26, 0.34, 0.17],
    featuredArchetypes: [
      'tarkari_didi',
      'mahila_market',
      'elderly_ama',
      'parent_child',
      'college_girl',
    ],
    featuredEvents: ['vendor_chiya_offer', 'heavy_bag_assist', 'elderly_boarding_help'],
    ambience: { crowdLevel: 0.7, hornFrequency: 0.55, riverHum: 0.75, workshopClang: 0.05 },
  },
  teku: {
    id: 'teku',
    name: 'Teku',
    nepaliName: 'टेकु',
    devanagariBoard: 'टेकु चोक · अटो वर्कसप',
    subtitle: 'Older commercial lanes, workshops & traditional brick houses',
    buildingPalette: ['#a86f54', '#9e684e', '#b98868', '#8d5b44'],
    accentColor: '#b5563c',
    signTexts: ['टेकु अटो वर्कसप', 'हार्डवेयर पसल', 'पुर्जा भण्डार', 'टेकु दोभान', 'मिठाई पसल'],
    landmarkKind: 'teku_workshops',
    demand: 4,
    baseFare: 30,
    commuterRushMultiplier: 0.95,
    trafficBias: 'moderate',
    overtakeLikelihood: 0.44,
    shortTripBias: 0.62,
    destinationWeights: [0.16, 0.18, 0.05, 0.42, 0.19],
    featuredArchetypes: [
      'office_dai',
      'buda_bajey',
      'sneaky_evader',
      'lama_monk',
      'guitar_youth',
    ],
    featuredEvents: ['insufficient_fare', 'landmark_stop_request', 'forgotten_umbrella'],
    ambience: { crowdLevel: 0.55, hornFrequency: 0.6, riverHum: 0.15, workshopClang: 0.85 },
  },
  ratnapark: {
    id: 'ratnapark',
    name: 'Ratnapark',
    nepaliName: 'रत्नपार्क',
    devanagariBoard: 'रत्नपार्क · बसपार्क',
    subtitle: 'Heart of Kathmandu transit, park railings & dense commuter hub',
    buildingPalette: ['#cbb89d', '#b7a48a', '#9ea99c', '#c3aa8c'],
    accentColor: '#2f6a56',
    signTexts: ['रत्नपार्क बसस्टप', 'पुस्तक पसल', 'घण्टाघर मार्ग', 'नयाँ सडक', 'स्टेशनरी'],
    landmarkKind: 'ratnapark_ghantaghar',
    demand: 7,
    baseFare: 30,
    commuterRushMultiplier: 1.45,
    trafficBias: 'heavy',
    overtakeLikelihood: 0.65,
    shortTripBias: 0.52,
    destinationWeights: [0.24, 0.18, 0.14, 0.05, 0.39],
    featuredArchetypes: [
      'college_girl',
      'college_boy',
      'mahila_office',
      'elderly_ama',
      'apanga_rider',
      'parent_child',
    ],
    featuredEvents: [
      'seat_disagreement',
      'late_exam_student',
      'elderly_boarding_help',
      'recurring_reunion',
    ],
    ambience: { crowdLevel: 1.0, hornFrequency: 0.72, riverHum: 0.0, workshopClang: 0.05 },
  },
  koteshwor: {
    id: 'koteshwor',
    name: 'Koteshwor',
    nepaliName: 'कोटेश्वर',
    devanagariBoard: 'कोटेश्वर चोक · अरनिको राजमार्ग',
    subtitle: 'Major eastern junction, merging traffic & commuter transfers',
    buildingPalette: ['#c4ac8f', '#b2987c', '#9da8ad', '#c09c7e'],
    accentColor: '#c97834',
    signTexts: ['कोटेश्वर चोक', 'भक्तपुर · बनेपा', 'मोमो कर्नर', 'मोबाइल सेन्टर', 'टिकट काउन्टर'],
    landmarkKind: 'koteshwor_junction',
    demand: 6,
    baseFare: 35,
    commuterRushMultiplier: 1.28,
    trafficBias: 'heavy',
    overtakeLikelihood: 0.76,
    shortTripBias: 0.28,
    destinationWeights: [0.32, 0.2, 0.14, 0.29, 0.05],
    featuredArchetypes: [
      'office_dai',
      'mahila_office',
      'college_boy',
      'tarkari_didi',
      'tourist_trekker',
    ],
    featuredEvents: ['wrong_bus_rider', 'forgotten_umbrella', 'vendor_chiya_offer'],
    ambience: { crowdLevel: 0.9, hornFrequency: 0.9, riverHum: 0.0, workshopClang: 0.1 },
  },
};

export const ORDERED_STOP_IDS: readonly KathmanduStopId[] = [
  'kalanki',
  'balkhu',
  'teku',
  'ratnapark',
  'koteshwor',
];

export function getLocationProfile(stopId: KathmanduStopId): KathmanduLocationProfile {
  return KATHMANDU_LOCATIONS[stopId] ?? KATHMANDU_LOCATIONS.kalanki;
}

export function getLocationByIndex(index: number): KathmanduLocationProfile {
  const safe = ((index % ORDERED_STOP_IDS.length) + ORDERED_STOP_IDS.length) % ORDERED_STOP_IDS.length;
  return KATHMANDU_LOCATIONS[ORDERED_STOP_IDS[safe]];
}
