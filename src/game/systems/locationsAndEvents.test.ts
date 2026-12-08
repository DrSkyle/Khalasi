import assert from 'node:assert/strict';
import test from 'node:test';
import {
  KATHMANDU_LOCATIONS,
  getLocationByIndex,
  getLocationProfile,
} from '../data/kathmanduLocations';
import { KATHMANDU_STOPS } from '../data/routes';
import {
  ALL_EVENT_KINDS,
  resolveDynamicEvent,
  stepDynamicEvents,
  triggerDynamicEvent,
} from './eventSystem';
import {
  RECURRING_REGULARS,
  buildRegularGreeting,
  getOrCreateRegularMemory,
  recordRegularInteraction,
} from './recurringPassengers';
import { boardPassenger, createInitialState, startGame } from './simulation';

test('All 5 authentic Kathmandu corridor stops exist in exact geographic order', () => {
  assert.deepEqual(
    KATHMANDU_STOPS.map((s) => s.id),
    ['kalanki', 'balkhu', 'teku', 'ratnapark', 'koteshwor']
  );
  assert.deepEqual(
    KATHMANDU_STOPS.map((s) => s.nepaliName),
    ['कलंकी', 'बल्खु', 'टेकु', 'रत्नपार्क', 'कोटेश्वर']
  );

  for (let i = 0; i < KATHMANDU_STOPS.length; i++) {
    const loc = getLocationByIndex(i);
    assert.equal(loc.id, KATHMANDU_STOPS[i].id);
    assert.ok(loc.signTexts.length >= 3);
    assert.ok(loc.demand > 0);
  }

  // Distinct gameplay profiles across locations
  assert.ok(
    getLocationProfile('ratnapark').demand >
      getLocationProfile('teku').demand
  );
  assert.equal(Object.keys(KATHMANDU_LOCATIONS).length, 5);
});

test('Dynamic event system triggers, enforces cooldowns, avoids repetition, and resolves rewards', () => {
  assert.ok(ALL_EVENT_KINDS.length >= 10);
  const state = createInitialState();
  startGame(state, true);
  const startCash = state.cash;
  const startXp = state.career.xp;

  const ev = triggerDynamicEvent(state, 'late_exam_student');
  assert.ok(ev);
  assert.equal(ev.kind, 'late_exam_student');
  assert.ok(state.dynamicEvents.active);

  const res = resolveDynamicEvent(state, 'primary');
  assert.equal(res.ok, true);
  assert.equal(state.dynamicEvents.active, null);
  assert.ok(state.dynamicEvents.cooldown >= 18);
  assert.ok(state.dynamicEvents.recentKinds.includes('late_exam_student'));
  assert.ok(state.cash >= startCash);
  assert.ok(state.career.xp > startXp);

  // Cooldown prevents immediate spamming
  stepDynamicEvents(state, 1.0);
  assert.equal(state.dynamicEvents.active, null);
});

test('Recurring Kathmandu regulars remember interactions and progress through 3 story stages', () => {
  assert.equal(RECURRING_REGULARS.length, 6);
  const state = createInitialState();
  startGame(state, true);

  const pax = boardPassenger(state, { archetype: 'buda_bajey', pickyAboutCrowd: false });
  assert.ok(pax);
  pax.regularId = 'reg_hari_bajey';

  const regDef = RECURRING_REGULARS.find((r) => r.id === 'reg_hari_bajey')!;
  const memBefore = getOrCreateRegularMemory(state, 'reg_hari_bajey');
  assert.equal(buildRegularGreeting(regDef, memBefore), regDef.greetings.first);

  for (let i = 0; i < 4; i++) {
    recordRegularInteraction(state, pax, 'helpful', 'teku');
  }
  const memAfter = state.recurringMemory['reg_hari_bajey'];
  assert.ok(memAfter.relationship >= 82);
  assert.equal(memAfter.storyStage, 3);
  assert.equal(memAfter.encounters, 4);

  // Short-changing damages relationship and triggers wary greeting
  recordRegularInteraction(state, pax, 'shortchanged', 'ratnapark');
  assert.equal(memAfter.lastOutcome, 'shortchanged');
  assert.equal(buildRegularGreeting(regDef, memAfter), regDef.greetings.wary);
});
