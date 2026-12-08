import { BusInterior } from '../bus/BusInterior';
import { setPlayerRole } from '../systems/careerSystem';
import { resolveDynamicEvent, triggerDynamicEvent } from '../systems/eventSystem';
import {
  applyBusPaint,
  purchaseGarageUpgrade,
  repairBusCondition,
  setBusName,
} from '../systems/garageSystem';
import {
  claimObjectiveReward,
  evaluateAchievements,
  recordObjectiveMetric,
} from '../systems/objectivesSystem';
import {
  soundDriverHornAction,
  toggleDriverDoorAction,
} from '../systems/simulation';
import type {
  BusPaintId,
  DynamicEventKind,
  PlayerRole,
  UpgradeCategory,
} from '../types';
import { KATHMANDU_STOPS } from '../data/routes';
import type { SavedCareer } from '../systems/save';
import {
  askPassengerToMoveSeat,
  assistPassenger,
  buyBusUpgrade,
  buyChiyaBreak,
  buyDrivingLicense,
  buyOwnMicrobusAndPromote,
  callOutToStreet,
  cancelPassengerInteraction,
  createInitialState,
  drainSignals,
  extendStopWait,
  guidePassenger,
  handBackChange,
  interactNearestPassenger,
  moveKhalasiByInput,
  resolveCaughtDispute,
  resolveStudentCard,
  resolveUnderpayment,
  setCameraView,
  slapRoofAction,
  startGame,
  stepSimulation,
  toggleCameraView,
  walkKhalasiToX,
  walkToPassenger,
} from '../systems/simulation';
import type { CameraView, GameSignal, GameState, Passenger } from '../types';
import { EventBus } from './EventBus';
import { SimulationClock } from './SimulationClock';

export interface GameManagerOptions {
  savedCareer?: SavedCareer | null;
  seed?: number;
  clock?: SimulationClock;
  events?: EventBus;
  interior?: BusInterior;
}

interface PassengerSnapshot {
  state: Passenger['state'];
  wantsExit: boolean;
  slotId: string | null;
  farePaid: boolean;
}

/**
 * Minimal orchestration layer coordinating SimulationClock, EventBus,
 * BusInterior, and the existing GameState simulation without rewriting
 * current gameplay mechanics.
 */
export class GameManager {
  public readonly clock: SimulationClock;
  public readonly events: EventBus;
  public readonly interior: BusInterior;
  public state: GameState;

  constructor(options: GameManagerOptions = {}) {
    this.clock = options.clock ?? new SimulationClock({ seed: options.seed });
    this.events = options.events ?? new EventBus();
    this.state = createInitialState(options.savedCareer);
    this.interior = options.interior ?? new BusInterior(this.state.busTierIndex);
  }

  public getState(): GameState {
    return this.state;
  }

  public startNew(savedCareer?: SavedCareer | null, startInside = false): void {
    const prevSettings = { ...this.state.settings };
    const fresh = createInitialState(savedCareer ?? null);
    if (!savedCareer) {
      fresh.settings = prevSettings;
    }
    startGame(fresh, startInside);
    this.state = fresh;
    this.interior.setBusTierIndex(fresh.busTierIndex);
    this.clock.setPaused(false);
  }

  public startCurrent(startInside = false): void {
    startGame(this.state, startInside);
    this.interior.setBusTierIndex(this.state.busTierIndex);
    this.clock.setPaused(false);
  }

  public setPaused(paused: boolean): void {
    this.state.paused = paused;
    this.clock.setPaused(paused);
  }

  public step(rawDt: number, externalPause = false): number {
    this.interior.setBusTierIndex(this.state.busTierIndex);
    const shouldPause = this.state.paused || externalPause;
    this.clock.setPaused(shouldPause);
    if (shouldPause) return 0;

    const dt = this.clock.consumeDelta(rawDt);
    if (dt <= 0) return 0;

    const prevAtStop = this.state.atStop;
    const prevStopIndex = this.state.currentStopIndex;
    const prevPassengers = new Map<string, PassengerSnapshot>();
    for (const p of this.state.passengers) {
      prevPassengers.set(p.id, {
        state: p.state,
        wantsExit: p.wantsExit,
        slotId: p.slotId,
        farePaid: p.farePaid,
      });
    }

    stepSimulation(this.state, dt);

    this.emitTransitionEvents(prevAtStop, prevStopIndex, prevPassengers);
    return dt;
  }

  private emitTransitionEvents(
    prevAtStop: boolean,
    prevStopIndex: number,
    prevPassengers: Map<string, PassengerSnapshot>
  ): void {
    const s = this.state;

    // Driver stop/departure transitions
    if (prevAtStop && !s.atStop) {
      this.events.emit('DRIVER_DEPARTED', {
        fromStopIndex: prevStopIndex,
        nextStopIndex: s.nextStopIndex,
        driverName: s.driver.name,
      });
    } else if (!prevAtStop && s.atStop) {
      const stop = KATHMANDU_STOPS[s.currentStopIndex];
      this.events.emit('DRIVER_ARRIVED', {
        stopIndex: s.currentStopIndex,
        stopName: stop.name,
        isMidRoute: s.isMidRouteStop,
      });
    }

    // Passenger lifecycle & stop-request transitions
    const currentIds = new Set<string>();
    for (const p of s.passengers) {
      currentIds.add(p.id);
      const prev = prevPassengers.get(p.id);
      if (!prev) {
        this.events.emit('PASSENGER_BOARDED', {
          passengerId: p.id,
          archetype: p.archetype,
          slotId: p.slotId,
          stopIndex: s.currentStopIndex,
        });
        continue;
      }

      if (prev.state !== 'seated' && p.state === 'seated' && p.slotId) {
        const slot = this.interior.getSlotById(p.slotId);
        this.events.emit('PASSENGER_SEATED', {
          passengerId: p.id,
          slotId: p.slotId,
          zone: slot?.zone ?? 'general',
        });
      } else if (prev.state !== 'standing' && p.state === 'standing' && p.slotId) {
        this.events.emit('PASSENGER_STANDING', {
          passengerId: p.id,
          slotId: p.slotId,
        });
      }

      if (!prev.wantsExit && p.wantsExit) {
        this.events.emit('PASSENGER_REQUESTED_STOP', {
          passengerId: p.id,
          stopIndex: s.nextStopIndex,
          midRoute: p.midRouteStopTriggered,
        });
      }

      if (prev.state !== 'exiting' && p.state === 'exiting') {
        this.events.emit('PASSENGER_EXITED', {
          passengerId: p.id,
          paid: p.farePaid,
          stopIndex: s.currentStopIndex,
          midRoute: s.isMidRouteStop,
        });
      }
    }

    // Also catch any passenger removed outright on the same tick
    for (const [id, prev] of prevPassengers.entries()) {
      if (!currentIds.has(id) && prev.state !== 'exiting') {
        this.events.emit('PASSENGER_EXITED', {
          passengerId: id,
          paid: prev.farePaid,
          stopIndex: s.currentStopIndex,
          midRoute: s.isMidRouteStop,
        });
      }
    }
  }

  public drainAudioSignals(): GameSignal[] {
    return drainSignals(this.state);
  }

  public moveKhalasi(dir: -1 | 0 | 1, dt: number): void {
    moveKhalasiByInput(this.state, dir, dt);
  }

  public walkToPassenger(passengerId: string | null): void {
    walkToPassenger(this.state, passengerId);
    if (passengerId) {
      this.events.emit('PLAYER_INTERACTED', {
        targetKind: 'passenger',
        targetId: passengerId,
        khalasiX: this.state.khalasiX,
      });
    }
  }

  public walkToAisle(wx: number): void {
    walkKhalasiToX(this.state, wx);
    this.events.emit('PLAYER_INTERACTED', {
      targetKind: 'aisle',
      khalasiX: this.state.khalasiX,
    });
  }

  public interactNearest(): boolean {
    const interacted = interactNearestPassenger(this.state);
    if (interacted && this.state.selectedPassengerId) {
      this.events.emit('PLAYER_INTERACTED', {
        targetKind: 'passenger',
        targetId: this.state.selectedPassengerId,
        khalasiX: this.state.khalasiX,
      });
    }
    return interacted;
  }

  public callOut(specificPedId?: string): { called: boolean; reason: string } {
    const res = callOutToStreet(this.state, specificPedId);
    this.events.emit('PLAYER_INTERACTED', {
      targetKind: 'curb',
      targetId: specificPedId,
      khalasiX: this.state.khalasiX,
    });
    return res;
  }

  public slapRoof(): void {
    const wasAtStop = this.state.atStop;
    const prevStopIndex = this.state.currentStopIndex;
    slapRoofAction(this.state);
    this.events.emit('PLAYER_INTERACTED', {
      targetKind: 'door',
      khalasiX: this.state.khalasiX,
    });
    if (wasAtStop && !this.state.atStop) {
      this.events.emit('DRIVER_DEPARTED', {
        fromStopIndex: prevStopIndex,
        nextStopIndex: this.state.nextStopIndex,
        driverName: this.state.driver.name,
      });
    }
  }

  public handBackChange(
    passengerId: string,
    changeGiven: number,
    deterministicRoll?: number
  ) {
    const target = this.state.passengers.find((p) => p.id === passengerId);
    const trueFare = target?.trueFare ?? 0;
    const result = handBackChange(
      this.state,
      passengerId,
      changeGiven,
      deterministicRoll
    );
    if (result.ok && !result.caught) {
      this.events.emit('FARE_RECEIVED', {
        passengerId,
        amount: result.kept,
        trueFare,
        changeGiven,
        shortage: result.shortage,
      });
    }
    return result;
  }

  public resolveDispute(
    passengerId: string,
    action: 'apologize' | 'bluff',
    deterministicRoll?: number
  ) {
    const target = this.state.passengers.find((p) => p.id === passengerId);
    const trueFare = target?.trueFare ?? 0;
    const shortage = target?.pendingShortage ?? 0;
    const res = resolveCaughtDispute(
      this.state,
      passengerId,
      action,
      deterministicRoll
    );
    if (res.earned > 0) {
      this.events.emit('FARE_RECEIVED', {
        passengerId,
        amount: res.earned,
        trueFare,
        changeGiven: Math.max(0, (target?.tenderedNote ?? res.earned) - res.earned),
        shortage: res.bluffed ? shortage : 0,
      });
    }
    return res;
  }

  public resolveUnderpayment(
    passengerId: string,
    action: 'request_balance' | 'forgive'
  ) {
    const target = this.state.passengers.find((p) => p.id === passengerId);
    const trueFare = target?.trueFare ?? 0;
    const res = resolveUnderpayment(this.state, passengerId, action);
    if (res.ok && res.earned > 0) {
      this.events.emit('FARE_RECEIVED', {
        passengerId,
        amount: res.earned,
        trueFare,
        changeGiven: 0,
        shortage: action === 'forgive' ? -res.shortage : 0,
      });
    }
    return res;
  }

  public resolveStudentCard(
    passengerId: string,
    decision: 'accept_discount' | 'reject_full'
  ) {
    const res = resolveStudentCard(this.state, passengerId, decision);
    if (res.ok && res.earned > 0) {
      this.events.emit('FARE_RECEIVED', {
        passengerId,
        amount: res.earned,
        trueFare: res.earned,
        changeGiven: 0,
        shortage: 0,
      });
    }
    return res;
  }

  public buyChiyaBreak() {
    return buyChiyaBreak(this.state);
  }

  public cancelInteraction(): void {
    cancelPassengerInteraction(this.state);
  }

  public assistPassenger(passengerId: string): boolean {
    return assistPassenger(this.state, passengerId);
  }

  public guidePassenger(passengerId: string): boolean {
    return guidePassenger(this.state, passengerId);
  }

  public moveSeat(passengerId: string): boolean {
    return askPassengerToMoveSeat(this.state, passengerId);
  }

  public extendWait(extraSeconds: number): void {
    extendStopWait(this.state, extraSeconds);
  }

  public setView(view: CameraView): void {
    setCameraView(this.state, view);
  }

  public toggleView(): void {
    toggleCameraView(this.state);
  }

  public buyBus(tierIndex: number): boolean {
    const ok = buyBusUpgrade(this.state, tierIndex);
    if (ok) {
      this.interior.setBusTierIndex(this.state.busTierIndex);
    }
    return ok;
  }

  public buyLicense(): boolean {
    return buyDrivingLicense(this.state);
  }

  public buyOwnBus(): boolean {
    return buyOwnMicrobusAndPromote(this.state);
  }

  public setRole(role: PlayerRole, opts?: { forcePractice?: boolean }) {
    return setPlayerRole(this.state, role, opts);
  }

  public setDriverInput(input: Partial<{ throttle: boolean; brake: boolean }>): void {
    if (typeof input.throttle === 'boolean') {
      this.state.driverInput.throttle = input.throttle;
    }
    if (typeof input.brake === 'boolean') {
      this.state.driverInput.brake = input.brake;
    }
  }

  public toggleDriverDoor() {
    return toggleDriverDoorAction(this.state);
  }

  public soundHorn(): void {
    soundDriverHornAction(this.state);
  }

  public purchaseUpgrade(category: UpgradeCategory) {
    const res = purchaseGarageUpgrade(this.state, category);
    if (res.ok) {
      this.state.pendingSignals.push({ type: 'garage_wrench', payload: { category } });
      evaluateAchievements(this.state);
    }
    return res;
  }

  public repairBus(mode: 'mechanical' | 'wash' | 'full') {
    const res = repairBusCondition(this.state, mode);
    if (res.ok) {
      this.state.pendingSignals.push({ type: 'garage_wrench', payload: { mode } });
    }
    return res;
  }

  public setPaint(paintId: BusPaintId) {
    const res = applyBusPaint(this.state, paintId);
    if (res.ok) {
      this.state.pendingSignals.push({ type: 'garage_wrench', payload: { paintId } });
    }
    return res;
  }

  public renameBus(name: string): string {
    return setBusName(this.state, name);
  }

  public resolveEvent(choice: 'primary' | 'secondary') {
    const res = resolveDynamicEvent(this.state, choice);
    if (res.ok) {
      recordObjectiveMetric(this.state, 'resolve_events', 1);
      evaluateAchievements(this.state);
    }
    return res;
  }

  public triggerEvent(kind?: DynamicEventKind) {
    return triggerDynamicEvent(this.state, kind);
  }

  public claimObjective(objectiveId: string) {
    return claimObjectiveReward(this.state, objectiveId);
  }

  public dispose(): void {
    this.events.clear();
  }
}
