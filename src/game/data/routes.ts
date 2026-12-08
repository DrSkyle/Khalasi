import type { BusSlot, BusTierDef, RouteStop } from '../types';
import { KATHMANDU_LOCATIONS } from './kathmanduLocations';

export const NEPALI_MONTHS = [
  'Baisakh',
  'Jestha',
  'Ashadh',
  'Shrawan',
  'Bhadra',
  'Ashwin',
  'Kartik',
  'Mangsir',
  'Poush',
  'Magh',
  'Falgun',
  'Chaitra',
] as const;

// Canonical 5-stop Kathmandu corridor: कलंकी → बल्खु → टेकु → रत्नपार्क → कोटेश्वर
export const KATHMANDU_STOPS: RouteStop[] = [
  {
    id: 'kalanki',
    name: KATHMANDU_LOCATIONS.kalanki.name,
    nepaliName: KATHMANDU_LOCATIONS.kalanki.nepaliName,
    vibe: 'junction',
    demand: KATHMANDU_LOCATIONS.kalanki.demand,
    baseFare: KATHMANDU_LOCATIONS.kalanki.baseFare,
    tagline: KATHMANDU_LOCATIONS.kalanki.subtitle,
  },
  {
    id: 'balkhu',
    name: KATHMANDU_LOCATIONS.balkhu.name,
    nepaliName: KATHMANDU_LOCATIONS.balkhu.nepaliName,
    vibe: 'market',
    demand: KATHMANDU_LOCATIONS.balkhu.demand,
    baseFare: KATHMANDU_LOCATIONS.balkhu.baseFare,
    tagline: KATHMANDU_LOCATIONS.balkhu.subtitle,
  },
  {
    id: 'teku',
    name: KATHMANDU_LOCATIONS.teku.name,
    nepaliName: KATHMANDU_LOCATIONS.teku.nepaliName,
    vibe: 'workshop',
    demand: KATHMANDU_LOCATIONS.teku.demand,
    baseFare: KATHMANDU_LOCATIONS.teku.baseFare,
    tagline: KATHMANDU_LOCATIONS.teku.subtitle,
  },
  {
    id: 'ratnapark',
    name: KATHMANDU_LOCATIONS.ratnapark.name,
    nepaliName: KATHMANDU_LOCATIONS.ratnapark.nepaliName,
    vibe: 'park',
    demand: KATHMANDU_LOCATIONS.ratnapark.demand,
    baseFare: KATHMANDU_LOCATIONS.ratnapark.baseFare,
    tagline: KATHMANDU_LOCATIONS.ratnapark.subtitle,
  },
  {
    id: 'koteshwor',
    name: KATHMANDU_LOCATIONS.koteshwor.name,
    nepaliName: KATHMANDU_LOCATIONS.koteshwor.nepaliName,
    vibe: 'hub',
    demand: KATHMANDU_LOCATIONS.koteshwor.demand,
    baseFare: KATHMANDU_LOCATIONS.koteshwor.baseFare,
    tagline: KATHMANDU_LOCATIONS.koteshwor.subtitle,
  },
];

export const BUS_TIERS: BusTierDef[] = [
  {
    id: 'rusty_micro',
    name: 'Old Kalanki Micro',
    subtitle: '14 Seats + 6 Standing · Classic rattling starter bus',
    cost: 0,
    seatCount: 14,
    fareBonus: 0,
    bodyColor: '#e9cfa7',
    stripeColor: '#486c6d',
    trimColor: '#b5563c',
    speedBonus: 1.0,
  },
  {
    id: 'painted_hiace',
    name: 'Himal Express HiAce',
    subtitle: '16 Seats + 6 Standing · +Rs. 5 fares & softer ride',
    cost: 1800,
    seatCount: 16,
    fareBonus: 5,
    bodyColor: '#efe0c2',
    stripeColor: '#36706d',
    trimColor: '#c44f3b',
    speedBonus: 1.08,
  },
  {
    id: 'valley_minibus',
    name: 'Kathmandu Valley Deluxe',
    subtitle: '18 Seats + 6 Standing · +Rs. 10 fares & plush benches',
    cost: 6500,
    seatCount: 18,
    fareBonus: 10,
    bodyColor: '#dce4d4',
    stripeColor: '#2f664d',
    trimColor: '#cf7d38',
    speedBonus: 1.15,
  },
];

export const DRIVER_CAREER_COSTS = {
  drivingLicense: 12000,
  ownMicrobus: 28000,
};

// Authentic Side-On Cutaway Layout (Back seats left -> Front driver right, 18 seated + 6 standing!)
// Spaced generously across the cabin windows so every illustrated character reads with studio clarity.
export const FULL_BUS_SLOTS: BusSlot[] = [
  // Back window row (10 seats)
  { id: 's_buda_1', zone: 'buda', label: 'Briddha', x: 126, y: 326, row: 'back' },
  { id: 's_buda_2', zone: 'buda', label: 'Briddha', x: 180, y: 326, row: 'back' },
  { id: 's_mahila_1', zone: 'mahila', label: 'Mahila', x: 234, y: 326, row: 'back' },
  { id: 's_mahila_2', zone: 'mahila', label: 'Mahila', x: 288, y: 326, row: 'back' },
  { id: 's_apanga_1', zone: 'apanga', label: 'Apanga', x: 342, y: 326, row: 'back' },
  { id: 's_gen_1', zone: 'general', label: 'Seat', x: 396, y: 326, row: 'back' },
  { id: 's_gen_2', zone: 'general', label: 'Seat', x: 450, y: 326, row: 'back' },
  { id: 's_gen_3', zone: 'general', label: 'Seat', x: 504, y: 326, row: 'back' },
  { id: 's_gen_4', zone: 'general', label: 'Seat', x: 558, y: 326, row: 'back' },
  { id: 's_gen_5', zone: 'general', label: 'Seat', x: 610, y: 326, row: 'back' },

  // Foreground aisle seats (seats 11..14 active at start, 15..18 unlock with bus/capacity upgrades)
  { id: 's_mahila_3', zone: 'mahila', label: 'Mahila', x: 154, y: 368, row: 'front' },
  { id: 's_buda_3', zone: 'buda', label: 'Briddha', x: 220, y: 368, row: 'front' },
  { id: 's_gen_6', zone: 'general', label: 'Seat', x: 286, y: 368, row: 'front' },
  { id: 's_gen_7', zone: 'general', label: 'Seat', x: 352, y: 368, row: 'front' },
  { id: 's_gen_8', zone: 'general', label: 'Seat', x: 418, y: 368, row: 'front' },
  { id: 's_gen_9', zone: 'general', label: 'Seat', x: 484, y: 368, row: 'front' },
  { id: 's_gen_10', zone: 'general', label: 'Seat', x: 550, y: 368, row: 'front' },
  { id: 's_gen_11', zone: 'general', label: 'Seat', x: 612, y: 368, row: 'front' },

  // 6 Standing Grab-Rail spots in the aisle
  { id: 'st_1', zone: 'standing', label: 'Stand', x: 192, y: 386, row: 'front' },
  { id: 'st_2', zone: 'standing', label: 'Stand', x: 262, y: 386, row: 'front' },
  { id: 'st_3', zone: 'standing', label: 'Stand', x: 334, y: 386, row: 'front' },
  { id: 'st_4', zone: 'standing', label: 'Stand', x: 432, y: 386, row: 'front' },
  { id: 'st_5', zone: 'standing', label: 'Stand', x: 514, y: 386, row: 'front' },
  { id: 'st_6', zone: 'standing', label: 'Stand', x: 590, y: 386, row: 'front' },
];

export function getActiveSlots(
  busTierIndex: number,
  capacityUpgradeLevel = 0
): BusSlot[] {
  const tier = BUS_TIERS[Math.min(BUS_TIERS.length - 1, Math.max(0, busTierIndex))];
  const allSeated = FULL_BUS_SLOTS.filter((s) => s.zone !== 'standing');
  const seatLimit = Math.min(allSeated.length, tier.seatCount + Math.max(0, capacityUpgradeLevel));
  const seated = allSeated.slice(0, seatLimit);
  const standing = FULL_BUS_SLOTS.filter((s) => s.zone === 'standing');
  return [...seated, ...standing];
}

export const DOOR_POS = { x: 682, y: 382 };
export const KHALASI_POS = { x: 656, y: 376 };
export const DRIVER_POS = { x: 786, y: 334 };
