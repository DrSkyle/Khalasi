import type { StudentIdCard } from '../types';

export const CURRENT_BS_YEAR = 2083;

const REAL_COLLEGES = [
  'Tri-Chandra Multiple Campus',
  'Pulchowk Engineering Campus (IOE)',
  'Patan Multiple Campus',
  'Amrit Science Campus (ASCOL)',
  'Shanker Dev Campus',
  'Padma Kanya Multiple Campus',
] as const;

const FAKE_COLLEGES = [
  'Ratnapark 100% Pass Academy',
  'Momo & Chiya University',
  'Kalanki Express Night College',
] as const;

function detRand(seed: number): number {
  const x = Math.sin(seed * 31.7 + 17.3) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Generates a Nepali college student ID card for 45% student fare discount inspection.
 * Roughly 55% are legitimate; 45% are expired, blurry photocopies, or fake colleges.
 */
export function generateStudentIdCard(
  studentName: string,
  fullFare: number,
  seed: number
): StudentIdCard {
  const roll = detRand(seed);
  const discountFare = Math.max(10, Math.round((fullFare * 0.55) / 5) * 5);
  const realCollege =
    REAL_COLLEGES[Math.floor(detRand(seed + 3) * REAL_COLLEGES.length)];

  if (roll < 0.55) {
    return {
      studentName,
      collegeName: realCollege,
      validUntilBS: CURRENT_BS_YEAR + 1 + (Math.floor(detRand(seed + 7) * 2)),
      issueReason: 'valid',
      stampText: 'TU OFFICIAL SEAL',
      discountFare,
      fullFare,
      inspected: false,
    };
  }

  if (roll < 0.78) {
    return {
      studentName,
      collegeName: realCollege,
      validUntilBS: 2076 + Math.floor(detRand(seed + 11) * 4),
      issueReason: 'expired',
      stampText: 'TU OFFICIAL SEAL',
      discountFare,
      fullFare,
      inspected: false,
    };
  }

  if (roll < 0.90) {
    return {
      studentName,
      collegeName: realCollege,
      validUntilBS: CURRENT_BS_YEAR + 1,
      issueReason: 'photocopy',
      stampText: 'BLURRY PHOTOCOPY · NO SEAL',
      discountFare,
      fullFare,
      inspected: false,
    };
  }

  const fakeCollege =
    FAKE_COLLEGES[Math.floor(detRand(seed + 13) * FAKE_COLLEGES.length)];
  return {
    studentName,
    collegeName: fakeCollege,
    validUntilBS: CURRENT_BS_YEAR + 2,
    issueReason: 'fake_college',
    stampText: 'UNOFFICIAL STAMP',
    discountFare,
    fullFare,
    inspected: false,
  };
}

export function isStudentCardLegit(card: StudentIdCard): boolean {
  return card.issueReason === 'valid' && card.validUntilBS >= CURRENT_BS_YEAR;
}
