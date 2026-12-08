import { BUS_TIERS, KATHMANDU_STOPS } from '../data/routes';
import type { DriverState, GameSignalType, GameState } from '../types';
import { applyDrivingWear, computeVehicleModifiers } from './garageSystem';

export interface DriverStepCallbacks {
  hasActiveDoorwayTransfer: (state: GameState) => boolean;
  emitSignal: (
    state: GameState,
    type: GameSignalType,
    payload?: Record<string, unknown>
  ) => void;
  onPullOverStop: (state: GameState, isMajorStop: boolean) => void;
  onArriveAtNextStop: (state: GameState) => void;
}

export const DRIVER_TIMING = {
  prepareDuration: 0.72, // gear shift + mirror check before rolling out
  stoppedSettleDuration: 0.55, // handbrake settle after stopping
  readyPromptDelay: 12.0, // gentle "ल भाइ, तयार भयो?" prompt once stop settles
  delayedPromptDelay: 32.0, // patient reminder when held at stop for long
  approachProgress: 0.9, // driver anticipates next major stop (~5.5s out)
  brakeProgress: 0.968, // driver smoothly brakes into stop position (~4s out)
  cruiseSpeedThreshold: 0.9,
  stopSpeedEpsilon: 0.025,
  segmentSeconds: 55,
} as const;

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/**
 * Trigger an event-driven driver speech line without random spam or repetition.
 */
export function speakDriverReaction(
  state: GameState,
  tag: string,
  line: string,
  duration = 2.8,
  opts: { force?: boolean; cooldown?: number } = {}
): boolean {
  const driver = state.driver;
  if (!opts.force) {
    if (driver.lastReactionTag === tag && driver.reactionCooldown > 0) {
      return false;
    }
    if (driver.reactionCooldown > 0 && driver.speechTimer > 0) {
      return false;
    }
  }
  driver.speech = line;
  driver.speechTimer = duration;
  driver.lastReactionTag = tag;
  driver.reactionCooldown = opts.cooldown ?? 4.5;
  return true;
}

/**
 * Transition helper ensuring clean state entry timers and audio signals.
 */
export function setDriverState(
  state: GameState,
  next: DriverState,
  emitSignal?: DriverStepCallbacks['emitSignal']
): void {
  if (state.driver.state === next) return;
  state.driver.state = next;

  if (next === 'PREPARING_TO_DEPART') {
    const mods = computeVehicleModifiers(
      state.upgrades,
      state.condition,
      state.weather === 'rain'
    );
    state.driver.stateTimer = DRIVER_TIMING.prepareDuration * mods.launchLagMultiplier;
    emitSignal?.(state, 'engine_engage');
  } else if (next === 'ACCELERATING') {
    state.driver.stateTimer = 0;
    emitSignal?.(state, 'engine_accel');
  } else if (next === 'BRAKING') {
    state.driver.stateTimer = 0;
    emitSignal?.(state, 'engine_brake');
  } else if (next === 'STOPPED') {
    state.driver.stateTimer = DRIVER_TIMING.stoppedSettleDuration;
  } else {
    state.driver.stateTimer = 0;
  }
}

/**
 * Check whether the driver can safely depart from a stop right now.
 */
export function canDriverDepart(
  state: GameState,
  hasActiveDoorwayTransfer: (s: GameState) => boolean
): { allowed: boolean; reason: 'ok' | 'exiting' | 'boarding' | 'not_at_stop' } {
  if (!state.atStop) return { allowed: false, reason: 'not_at_stop' };
  if (hasActiveDoorwayTransfer(state)) {
    const exitingActive = state.passengers.some((p) => p.state === 'exiting');
    return { allowed: false, reason: exitingActive ? 'exiting' : 'boarding' };
  }
  return { allowed: true, reason: 'ok' };
}

/**
 * Handle the Khalasi's roof-tap signal (departure at stop OR pull-over request while moving).
 */
export function handleDriverRoofSignal(
  state: GameState,
  callbacks: Pick<DriverStepCallbacks, 'hasActiveDoorwayTransfer' | 'emitSignal'>
): void {
  if (state.atStop) {
    const check = canDriverDepart(state, callbacks.hasActiveDoorwayTransfer);
    if (!check.allowed) {
      if (check.reason === 'exiting') {
        speakDriverReaction(
          state,
          'doorway_exiting',
          'पछाडि मान्छे झर्दैछ!',
          2.8,
          { force: true, cooldown: 2.0 }
        );
      } else {
        speakDriverReaction(
          state,
          'doorway_boarding',
          'ढोका हेर है! मान्छे चढ्दैछ!',
          2.8,
          { force: true, cooldown: 2.0 }
        );
      }
      state.driver.mood = 'grumpy';
      state.stopWaitRemaining = Math.max(state.stopWaitRemaining, 3.5);
      return;
    }

    // Clear to depart: close door, acknowledge Khalasi, engage 1st gear
    state.atStop = false;
    state.isMidRouteStop = false;
    state.stopRequested = false;
    state.stopWaitRemaining = 0;
    state.stopWaitTotalElapsed = 0;
    state.targetBusSpeed = 1.0;
    state.driver.departureSignaled = true;
    state.driver.mood = 'calm';
    state.khalasiSpeech = 'ठप ठप! ल गुरुजी जाऊँ!';
    state.khalasiSpeechTimer = 2.0;

    setDriverState(state, 'PREPARING_TO_DEPART', callbacks.emitSignal);
    callbacks.emitSignal(state, 'door_close');
    callbacks.emitSignal(state, 'driver_ack');
    speakDriverReaction(state, 'depart_prep', 'ढोका हेर है, निस्क्यौँ!', 2.3, {
      force: true,
      cooldown: 3.0,
    });
    return;
  }

  // Bus is moving: Khalasi requests a pull-over stop
  state.stopRequested = true;
  state.targetBusSpeed = 0;
  state.khalasiSpeech = 'गुरुजी, साइड लगाउनुस्! रोक्नुस्!';
  state.khalasiSpeechTimer = 2.2;
  if (state.driver.state !== 'BRAKING' && state.driver.state !== 'STOPPED') {
    setDriverState(state, 'BRAKING', callbacks.emitSignal);
    speakDriverReaction(state, 'brake_midroute', 'हुन्छ, साइड लगाउँदैछु।', 2.4, {
      cooldown: 3.0,
    });
  }
}

/**
 * Player-controlled Door Toggle when driving in Driver Mode.
 * Enforces safe departure checks and awards clean departure training credit.
 */
export function playerDriverToggleDoor(
  state: GameState,
  callbacks: Pick<DriverStepCallbacks, 'hasActiveDoorwayTransfer' | 'emitSignal' | 'onPullOverStop'>
): { ok: boolean; message: string } {
  if (state.career.role !== 'driver') {
    return { ok: false, message: 'Switch to Driver Mode to operate the door.' };
  }

  if (state.atStop) {
    const check = canDriverDepart(state, callbacks.hasActiveDoorwayTransfer);
    if (!check.allowed) {
      state.khalasiSpeech =
        check.reason === 'exiting'
          ? 'गुरुजी पख्नुस्, यात्रु झर्दै हुनुहुन्छ!'
          : 'गुरुजी पख्नुस्, मान्छे चढ्दैछन्!';
      state.khalasiSpeechTimer = 2.4;
      return { ok: false, message: 'Wait for passengers to clear the doorway.' };
    }
    state.atStop = false;
    state.isMidRouteStop = false;
    state.stopRequested = false;
    state.stopWaitRemaining = 0;
    state.stopWaitTotalElapsed = 0;
    state.career.training.cleanDepartures += 1;
    state.journeyLedger.smoothDrivingBonus += 8;
    setDriverState(state, 'PREPARING_TO_DEPART', callbacks.emitSignal);
    callbacks.emitSignal(state, 'door_close');
    return { ok: true, message: 'Door closed — safe to accelerate!' };
  }

  // Only open door when bus is stopped or nearly halted!
  if (state.busSpeed > 0.08) {
    state.khalasiSpeech = 'गुरुजी, पहिले गाडी राम्ररी रोक्नुस्!';
    state.khalasiSpeechTimer = 2.2;
    return { ok: false, message: 'Brake to a stop before opening the door.' };
  }

  state.busSpeed = 0;
  callbacks.onPullOverStop(state, false);
  state.career.training.smoothStops += 1;
  state.journeyLedger.smoothDrivingBonus += 10;
  return { ok: true, message: 'Pulled over smoothly & opened door.' };
}

/**
 * Player-controlled Kathmandu microbus horn in Driver Mode.
 */
export function playerDriverSoundHorn(
  state: GameState,
  emitSignal: DriverStepCallbacks['emitSignal']
): void {
  if (state.driverInput.hornTimer > 0) return;
  state.driverInput.hornTimer = 1.6;
  emitSignal(state, 'bus_horn');
  // Gently nudge stopped/idling same_bus traffic slightly faster when blockage is nearly clear
  if (state.traffic.congestion === 'blocked' && state.traffic.blockageRemaining > 1.0) {
    state.traffic.blockageRemaining = Math.max(0.8, state.traffic.blockageRemaining - 0.8);
  }
}

/**
 * Called right when the bus comes to a halt at a major or mid-route stop.
 */
export function onDriverReachedStop(
  state: GameState,
  isMajorStop: boolean,
  emitSignal: DriverStepCallbacks['emitSignal']
): void {
  state.busSpeed = 0;
  state.targetBusSpeed = 0;
  state.driver.departureSignaled = false;
  state.driver.mood = 'calm';
  setDriverState(state, 'STOPPED', emitSignal);

  const stop = KATHMANDU_STOPS[state.currentStopIndex];
  if (isMajorStop) {
    speakDriverReaction(
      state,
      `arrived_${stop.id}`,
      `${stop.nepaliName} पुग्यो, ढोका खोल भाइ।`,
      3.0,
      { force: true, cooldown: 4.0 }
    );
  } else {
    speakDriverReaction(
      state,
      'arrived_midroute',
      'रोकियो भाइ, बिस्तारै झर्न देऊ।',
      2.6,
      { force: true, cooldown: 3.5 }
    );
  }
}

/**
 * Deterministic step for both Autonomous Driver (Khalasi Role) and Direct Player Driver Mode,
 * integrating Garage upgrade physics, rain grip, traffic safety, and smooth suspension kinematics.
 */
export function stepDriverAndVehicle(
  state: GameState,
  dt: number,
  callbacks: DriverStepCallbacks
): void {
  const driver = state.driver;
  const tier = BUS_TIERS[state.busTierIndex];
  const prevSpeed = state.busSpeed;
  const mods = computeVehicleModifiers(
    state.upgrades,
    state.condition,
    state.weather === 'rain'
  );

  if (driver.reactionCooldown > 0) {
    driver.reactionCooldown = Math.max(0, driver.reactionCooldown - dt);
  }
  if (state.driverInput.hornTimer > 0) {
    state.driverInput.hornTimer = Math.max(0, state.driverInput.hornTimer - dt);
  }

  let harshBraking = false;

  // =========================================================================
  // PLAYABLE DRIVER MODE (when player is behind the steering wheel!)
  // =========================================================================
  if (state.career.role === 'driver') {
    const trafficSpeedCap = clamp(state.traffic?.speedCap ?? 1.0, 0, 1);

    if (state.atStop) {
      if (state.busSpeed > 0) {
        state.busSpeed = Math.max(0, state.busSpeed - dt * 1.4);
      }
      state.stopWaitTotalElapsed += dt;
      state.stopWaitRemaining = Math.max(0, state.stopWaitRemaining - dt);
      driver.state = 'WAITING_AT_STOP';

      // Auto-depart gently if player presses throttle when doorway is completely clear
      if (
        state.driverInput.throttle &&
        !callbacks.hasActiveDoorwayTransfer(state)
      ) {
        playerDriverToggleDoor(state, callbacks);
      }
    } else {
      const accelRate = 0.44 * mods.accelMultiplier;
      const brakeRate = 0.85 * mods.brakeMultiplier;
      const coastDrag = 0.14;

      if (state.driverInput.brake) {
        if (state.busSpeed > 0.65) {
          harshBraking = true;
          state.career.training.harshBrakes += 1;
        }
        state.busSpeed = Math.max(0, state.busSpeed - brakeRate * dt);
        setDriverState(state, 'BRAKING', callbacks.emitSignal);
      } else if (state.driverInput.throttle) {
        const cap = Math.min(1.0, Math.max(0.06, trafficSpeedCap));
        if (state.busSpeed > cap + 0.02) {
          // Safety collision prevention with lead traffic in same_bus lane
          state.busSpeed = Math.max(cap, state.busSpeed - brakeRate * 0.9 * dt);
          setDriverState(state, 'BRAKING');
        } else {
          state.busSpeed = Math.min(cap, state.busSpeed + accelRate * dt);
          setDriverState(
            state,
            state.busSpeed >= 0.72 ? 'CRUISING' : 'ACCELERATING',
            callbacks.emitSignal
          );
        }
      } else {
        // Gentle engine braking / coasting
        state.busSpeed = Math.max(0, state.busSpeed - coastDrag * dt);
        if (state.busSpeed > trafficSpeedCap + 0.04) {
          state.busSpeed = Math.max(
            trafficSpeedCap,
            state.busSpeed - brakeRate * 0.75 * dt
          );
        }
        if (state.busSpeed <= 0.03) {
          driver.state = 'STOPPED';
        }
      }

      if (state.busSpeed >= 0.28 && !harshBraking) {
        state.career.training.safeCruisingSeconds += dt;
      }

      // Advance world & route progress
      const effSpeed = state.busSpeed * tier.speedBonus * mods.speedMultiplier;
      state.worldScroll += effSpeed * dt * 130;
      state.segmentProgress += (state.busSpeed * mods.speedMultiplier * dt) / DRIVER_TIMING.segmentSeconds;
      state.journeyLedger.distanceUnits += effSpeed * dt;

      // Arriving at major stop: smooth stop earns bonus!
      if (state.segmentProgress >= 1.0) {
        if (state.busSpeed <= 0.55) {
          state.career.training.smoothStops += 1;
          state.journeyLedger.smoothDrivingBonus += 15;
        }
        callbacks.onArriveAtNextStop(state);
      }
    }
  } else {
    // =========================================================================
    // AUTONOMOUS DRIVER MODE (classic Khalasi gameplay — 100% preserved!)
    // =========================================================================
    if (state.atStop && driver.state !== 'STOPPED' && driver.state !== 'WAITING_AT_STOP') {
      driver.state = 'WAITING_AT_STOP';
      driver.stateTimer = 0;
    } else if (
      !state.atStop &&
      (driver.state === 'STOPPED' || driver.state === 'WAITING_AT_STOP')
    ) {
      driver.state = state.stopRequested
        ? 'BRAKING'
        : state.busSpeed >= DRIVER_TIMING.cruiseSpeedThreshold
          ? 'CRUISING'
          : 'ACCELERATING';
    }

    if (state.atStop) {
      if (state.busSpeed > 0) {
        state.busSpeed = Math.max(0, state.busSpeed - dt * 1.4);
      }
      state.stopWaitTotalElapsed += dt;
      state.stopWaitRemaining = Math.max(0, state.stopWaitRemaining - dt);

      if (driver.state === 'STOPPED') {
        driver.stateTimer = Math.max(0, driver.stateTimer - dt);
        if (driver.stateTimer <= 0) {
          setDriverState(state, 'WAITING_AT_STOP');
        }
      } else {
        const doorwayBusy = callbacks.hasActiveDoorwayTransfer(state);
        const approachingCommuter = state.curbCommuters.some(
          (c) => c.intent === 'boarding'
        );

        if (doorwayBusy) {
          driver.mood = 'calm';
        } else if (
          !approachingCommuter &&
          state.stopWaitTotalElapsed >= DRIVER_TIMING.delayedPromptDelay
        ) {
          driver.mood = 'grumpy';
          speakDriverReaction(
            state,
            'delayed_at_stop',
            'अब जाम छ, पर्खौँ कि जाऊँ भाइ?',
            3.4,
            { cooldown: 14.0 }
          );
        } else if (
          !approachingCommuter &&
          state.stopWaitTotalElapsed >= DRIVER_TIMING.readyPromptDelay
        ) {
          driver.mood = 'calm';
          speakDriverReaction(state, 'ready_to_depart', 'ल भाइ, तयार भयो?', 3.0, {
            cooldown: 12.0,
          });
        }
      }
    } else {
      const cruiseTarget = clamp(state.targetBusSpeed, 0, 1);
      const trafficSpeedCap = clamp(state.traffic?.speedCap ?? 1.0, 0, 1);
      const effectiveTarget = Math.min(cruiseTarget, trafficSpeedCap);
      const trafficBlocked =
        !state.stopRequested &&
        state.segmentProgress < DRIVER_TIMING.brakeProgress &&
        trafficSpeedCap <= 0.1;

      if (driver.state === 'PREPARING_TO_DEPART') {
        if (state.stopRequested) {
          setDriverState(state, 'BRAKING', callbacks.emitSignal);
        } else if (state.busSpeed >= 0.35) {
          setDriverState(state, 'ACCELERATING');
        } else {
          driver.stateTimer = Math.max(0, driver.stateTimer - dt);
          if (driver.stateTimer < 0.2 && !trafficBlocked) {
            state.busSpeed = Math.min(0.08, state.busSpeed + dt * 0.25);
          }
          if (driver.stateTimer <= 0) {
            setDriverState(state, 'ACCELERATING', callbacks.emitSignal);
          }
        }
      }

      if (driver.state === 'ACCELERATING') {
        if (state.stopRequested) {
          setDriverState(state, 'BRAKING', callbacks.emitSignal);
        } else if (state.segmentProgress >= DRIVER_TIMING.brakeProgress) {
          setDriverState(state, 'BRAKING', callbacks.emitSignal);
        } else if (state.segmentProgress >= DRIVER_TIMING.approachProgress) {
          setDriverState(state, 'APPROACHING_STOP');
        } else if (trafficBlocked) {
          setDriverState(state, 'BRAKING', callbacks.emitSignal);
          speakDriverReaction(
            state,
            'traffic_blocked',
            'अगाडि जाम पर्यो, एकछिन रोकौँ।',
            3.0,
            { cooldown: 14.0 }
          );
        } else {
          const baseAccel =
            state.busSpeed < 0.25 ? 0.34 : state.busSpeed < 0.72 ? 0.44 : 0.28;
          const accelRate = baseAccel * mods.accelMultiplier;
          if (state.busSpeed > effectiveTarget + 0.02) {
            state.busSpeed = Math.max(
              effectiveTarget,
              state.busSpeed - dt * 0.52 * mods.brakeMultiplier
            );
          } else {
            state.busSpeed = Math.min(effectiveTarget, state.busSpeed + accelRate * dt);
          }
          if (
            effectiveTarget >= 0.55 &&
            state.busSpeed >= DRIVER_TIMING.cruiseSpeedThreshold * effectiveTarget
          ) {
            setDriverState(state, 'CRUISING');
          }
        }
      } else if (driver.state === 'CRUISING') {
        if (state.stopRequested) {
          setDriverState(state, 'BRAKING', callbacks.emitSignal);
        } else if (state.segmentProgress >= DRIVER_TIMING.brakeProgress) {
          setDriverState(state, 'BRAKING', callbacks.emitSignal);
        } else if (state.segmentProgress >= DRIVER_TIMING.approachProgress) {
          setDriverState(state, 'APPROACHING_STOP');
          const nextStop = KATHMANDU_STOPS[state.nextStopIndex];
          speakDriverReaction(
            state,
            `approach_${nextStop.id}`,
            `${nextStop.nepaliName} आयो है, तयार हुनुस्!`,
            3.0,
            { cooldown: 6.0 }
          );
        } else if (trafficBlocked) {
          setDriverState(state, 'BRAKING', callbacks.emitSignal);
          speakDriverReaction(
            state,
            'traffic_blocked',
            'अगाडि जाम पर्यो, एकछिन रोकौँ।',
            3.0,
            { cooldown: 14.0 }
          );
        } else {
          const diff = effectiveTarget - state.busSpeed;
          if (diff < -0.02) {
            state.busSpeed = Math.max(
              effectiveTarget,
              state.busSpeed - dt * 0.56 * mods.brakeMultiplier
            );
            if (trafficSpeedCap < 0.72 && state.traffic?.leadGapPx !== null) {
              speakDriverReaction(
                state,
                'traffic_slow',
                'अलि जाम छ भाइ, बिस्तारै जाऔँ।',
                2.8,
                { cooldown: 18.0 }
              );
            }
          } else {
            state.busSpeed = clamp(
              state.busSpeed + diff * Math.min(1, dt * 1.8),
              0,
              1
            );
          }
        }
      } else if (driver.state === 'APPROACHING_STOP') {
        if (state.stopRequested || state.segmentProgress >= DRIVER_TIMING.brakeProgress) {
          setDriverState(state, 'BRAKING', callbacks.emitSignal);
        } else {
          const span = DRIVER_TIMING.brakeProgress - DRIVER_TIMING.approachProgress;
          const frac = clamp(
            (state.segmentProgress - DRIVER_TIMING.approachProgress) / span,
            0,
            1
          );
          const approachTarget = Math.min(0.96 - frac * 0.4, Math.max(0.24, trafficSpeedCap));
          if (state.busSpeed > approachTarget) {
            state.busSpeed = Math.max(approachTarget, state.busSpeed - dt * 0.45);
          } else {
            state.busSpeed = Math.min(approachTarget, state.busSpeed + dt * 0.28);
          }
        }
      } else if (driver.state === 'BRAKING') {
        if (state.stopRequested) {
          const brakeRate =
            (state.busSpeed > 0.35 ? 0.68 : 0.52) * mods.brakeMultiplier;
          state.busSpeed = Math.max(0, state.busSpeed - brakeRate * dt);
          if (state.busSpeed <= DRIVER_TIMING.stopSpeedEpsilon) {
            state.busSpeed = 0;
            callbacks.onPullOverStop(state, false);
          }
        } else if (state.segmentProgress >= DRIVER_TIMING.brakeProgress) {
          const remaining = Math.max(0, 1.0 - state.segmentProgress);
          if (remaining > 0.004) {
            const guideSpeed = clamp(remaining * 17.5, 0.16, 0.56);
            if (state.busSpeed > guideSpeed) {
              state.busSpeed = Math.max(
                guideSpeed,
                state.busSpeed - dt * 0.65 * mods.brakeMultiplier
              );
            } else {
              state.busSpeed = Math.min(guideSpeed, state.busSpeed + dt * 0.25);
            }
          } else {
            state.busSpeed = Math.max(0, state.busSpeed - dt * 0.88 * mods.brakeMultiplier);
            if (state.busSpeed <= DRIVER_TIMING.stopSpeedEpsilon) {
              state.busSpeed = 0;
              state.segmentProgress = 1.0;
            }
          }
        } else {
          if (trafficSpeedCap > 0.24) {
            setDriverState(state, 'ACCELERATING', callbacks.emitSignal);
            speakDriverReaction(
              state,
              'traffic_cleared',
              'ल जाम खुल्यो, अगाडि बढौँ।',
              2.6,
              { cooldown: 14.0 }
            );
          } else {
            const targetTrafficSpeed = Math.min(0.12, trafficSpeedCap);
            if (state.busSpeed > targetTrafficSpeed) {
              state.busSpeed = Math.max(
                targetTrafficSpeed,
                state.busSpeed - dt * 0.72 * mods.brakeMultiplier
              );
            }
            if (trafficSpeedCap <= 0.05 && state.busSpeed <= DRIVER_TIMING.stopSpeedEpsilon) {
              state.busSpeed = 0;
            }
          }
        }
      }

      if (!state.atStop) {
        const effSpeed = state.busSpeed * tier.speedBonus * mods.speedMultiplier;
        state.worldScroll += effSpeed * dt * 130;
        state.segmentProgress +=
          (state.busSpeed * mods.speedMultiplier * dt) / DRIVER_TIMING.segmentSeconds;
        state.journeyLedger.distanceUnits += effSpeed * dt;

        if (state.segmentProgress >= 1.0) {
          callbacks.onArriveAtNextStop(state);
        }
      }
    }
  }

  // Gradual vehicle wear while driving
  applyDrivingWear(state, dt, harshBraking);

  // Deterministic longitudinal acceleration, cabin suspension pitch/bounce, steering & driver posture
  const rawAccel = dt > 0 ? (state.busSpeed - prevSpeed) / dt : 0;
  const clampedAccel = clamp(rawAccel * 1.4, -1, 1);
  state.busAcceleration +=
    (clampedAccel - state.busAcceleration) * Math.min(1, dt * 8.0);

  const desiredPitch = state.settings.reducedMotion
    ? 0
    : clamp(-state.busAcceleration * 0.0095 * mods.bounceMultiplier, -0.0085, 0.0105);
  state.suspensionPitch +=
    (desiredPitch - state.suspensionPitch) * Math.min(1, dt * 6.5);

  const engineFreq = state.atStop ? 17.0 : 17.0 + state.busSpeed * 13.0;
  state.enginePhase = (state.enginePhase + dt * engineFreq) % (Math.PI * 200);

  if (state.settings.reducedMotion) {
    state.suspensionBounce = 0;
  } else if (state.atStop) {
    const idleAmp = (driver.state === 'PREPARING_TO_DEPART' ? 0.65 : 0.38) * mods.bounceMultiplier;
    state.suspensionBounce = Math.sin(state.enginePhase) * idleAmp;
  } else {
    const roadHeave =
      (Math.sin(state.enginePhase * 0.55) * 1.15 * state.busSpeed +
        Math.sin(state.enginePhase * 1.25) * 0.35 * state.busSpeed) *
      mods.bounceMultiplier;
    const brakeSquat = Math.max(0, -state.busAcceleration) * 1.1 * mods.bounceMultiplier;
    state.suspensionBounce = roadHeave + brakeSquat;
  }

  const steerSpeed = state.atStop ? 0.6 : 2.1 + state.busSpeed * 3.4;
  driver.steeringPhase =
    (driver.steeringPhase + dt * steerSpeed) % (Math.PI * 200);
  const targetLean = state.settings.reducedMotion
    ? 0
    : clamp(-state.busAcceleration * 0.85, -0.75, 0.9);
  driver.postureLean += (targetLean - driver.postureLean) * Math.min(1, dt * 7.0);
}
