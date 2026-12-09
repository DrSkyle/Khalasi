import assert from 'node:assert/strict';
import test from 'node:test';
import { formatNepali, toRomanNepali } from './nepaliText';

test('toRomanNepali converts Kathmandu microbus dialogue into natural readable Roman Nepali', () => {
  assert.equal(
    toRomanNepali('रत्नपार्क! कोटेश्वर! आउनुस् है!'),
    'Ratnapark! Koteshwor! Aunus hai!'
  );
  assert.equal(
    toRomanNepali('भाइ, भाडा लिनुस्, फिर्ता दिनुस् है।'),
    'Bhai, bhada linus, firta dinus hai.'
  );
  assert.equal(
    toRomanNepali('ठक-ठक'),
    'Thak-Thak'
  );
  assert.equal(
    toRomanNepali('ट्राफिक दाइ चेकिङ!'),
    'Traffic Dai Checking!'
  );
  assert.equal(
    toRomanNepali('+रू 45 · यात्रु बोलाइयो!'),
    '+Rs. 45 · yatru bolaiyo!'
  );
  assert.equal(
    toRomanNepali('बा २ ख ४८२१ · हिमाल यातायात'),
    'Ba 2 Kha 4821 · Himal Yatayat'
  );
});

test('formatNepali defaults to roman and preserves exact Devanagari when devanagari is selected', () => {
  const sample = 'कलङ्कीमा छौँ — अलि कुर्ने कि जाने भाइ?';
  assert.equal(formatNepali(sample, 'devanagari'), sample);
  const roman = formatNepali(sample, 'roman');
  assert.ok(!/[\u0900-\u097F]/.test(roman), `Expected zero Devanagari chars, got: ${roman}`);
  assert.ok(roman.includes('Kalanki'));
  assert.ok(roman.toLowerCase().includes('bhai'));
});
