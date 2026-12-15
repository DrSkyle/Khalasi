import { ShoutRing, ShoutResult } from './ShoutRing';
import { ArrowLeft, ArrowRight, DoorOpen, Gauge, Hand, Megaphone, Volume2 } from 'lucide-react';
import type { GameState } from '../game/types';
import { formatNepali } from '../game/utils/nepaliText';

interface DriverControlsBarProps {
  state: GameState;
  onThrottleChange: (active: boolean) => void;
  onBrakeChange: (active: boolean) => void;
  onToggleDoor: () => void;
  onSoundHorn: () => void;
  onSwitchRole: () => void;
  // Touch-friendly Khalasi mobile helpers
  onKhalasiHoldDir: (dir: -1 | 0 | 1) => void;
  onKhalasiInteract: () => void;
  onKhalasiCallOut: () => void;
  onKhalasiSlapRoof: () => void;
}

export function DriverControlsBar({
  state,
  onThrottleChange,
  onBrakeChange,
  onToggleDoor,
  onSoundHorn,
  onSwitchRole,
  onKhalasiHoldDir,
  onKhalasiInteract,
  onKhalasiCallOut,
  onKhalasiSlapRoof,
}: DriverControlsBarProps) {
  const isDriver = state.career.role === 'driver';
  const script = state.settings.nepaliScript ?? 'roman';
  const thakThak = formatNepali('ठक-ठक', script);
  const speedKmh = Math.round(state.busSpeed * 42);
  const doorIsOpen = state.doorOpen > 0.5;

  if (!isDriver) {
    const callCoolingDown = state.callCooldown > 0;
    const isRivalRace =
      state.dynamicEvents.active?.kind === 'rival_microbus_race';
    const isTrafficCheck =
      state.dynamicEvents.active?.kind === 'traffic_police_check';

    return (
      <>
        <ShoutResult state={state} />
        {/* Touch-friendly bottom bar on phone / tablet */}
        <div
          className="pointer-events-none absolute right-3 bottom-3 left-3 z-20 flex items-center justify-between gap-3 [@media(hover:hover)_and_(pointer:fine)]:hidden"
          aria-label="Touch khalasi controls"
        >
          <div className="pointer-events-auto flex items-center gap-2.5">
            <button
              type="button"
              aria-label="Walk left"
              onPointerDown={() => onKhalasiHoldDir(-1)}
              onPointerUp={() => onKhalasiHoldDir(0)}
              onPointerLeave={() => onKhalasiHoldDir(0)}
              onPointerCancel={() => onKhalasiHoldDir(0)}
              className="flex h-14 w-14 touch-none items-center justify-center rounded-xl border-2 border-[#5c4239] bg-[#241819]/92 text-[#f6ead4] shadow-lg active:scale-95 active:bg-[#3d2a2b] sm:h-16 sm:w-16"
            >
              <ArrowLeft className="h-7 w-7 sm:h-8 sm:w-8" />
            </button>
            <button
              type="button"
              aria-label="Walk right"
              onPointerDown={() => onKhalasiHoldDir(1)}
              onPointerUp={() => onKhalasiHoldDir(0)}
              onPointerLeave={() => onKhalasiHoldDir(0)}
              onPointerCancel={() => onKhalasiHoldDir(0)}
              className="flex h-14 w-14 touch-none items-center justify-center rounded-xl border-2 border-[#5c4239] bg-[#241819]/92 text-[#f6ead4] shadow-lg active:scale-95 active:bg-[#3d2a2b] sm:h-16 sm:w-16"
            >
              <ArrowRight className="h-7 w-7 sm:h-8 sm:w-8" />
            </button>
          </div>

          <div className="pointer-events-auto flex items-center gap-2">
            <button
              type="button"
              onClick={onKhalasiInteract}
              className="flex h-14 touch-none items-center gap-1.5 rounded-xl border-2 border-[#d6aa5c] bg-[#f4be55] px-4 text-sm font-extrabold text-[#231618] shadow-lg active:scale-95 sm:h-16 sm:px-5"
            >
              <Hand className="h-5 w-5" />
              <span>Fare</span>
            </button>
            <button
              type="button"
              onClick={onKhalasiCallOut}
              aria-label="Call out stop"
              className="relative flex h-14 w-14 touch-none items-center justify-center rounded-xl border-2 border-[#5c4239] bg-[#241819]/92 text-[#f6ead4] shadow-lg active:scale-95 sm:h-16 sm:w-16"
            >
              <ShoutRing state={state} />
              <Megaphone className="h-6 w-6 text-[#f4be55]" />
            </button>
            <button
              type="button"
              onClick={onKhalasiSlapRoof}
              className="flex h-14 touch-none items-center gap-1 rounded-xl border-2 border-[#5c4239] bg-[#9e352c] px-4 text-sm font-extrabold text-[#fff4e6] shadow-lg active:scale-95 sm:h-16 sm:px-5"
            >
              <span>{thakThak}</span>
            </button>
          </div>
        </div>

        {/* Clean clickable keyboard keycap bar for desktop / big screens */}
        <div
          className="pointer-events-none absolute right-3 bottom-2.5 left-3 z-20 hidden items-center justify-center [@media(hover:hover)_and_(pointer:fine)]:flex"
          aria-label="Keyboard controls"
          data-testid="desktop-controls-bar"
        >
          <div className="pointer-events-auto flex items-center gap-1.5 rounded-xl border border-[#5c4239]/80 bg-[#241819]/88 px-2.5 py-1.5 text-[0.7rem] font-bold text-[#f6ead4] shadow-lg backdrop-blur-[2px]">
            <span className="flex items-center gap-1.5 px-1.5 py-0.5 text-[#dfd0ba]">
              <kbd className="font-mono-num rounded border border-[#73574b] bg-[#362628] px-1.5 py-0.5 text-[0.65rem] font-extrabold text-[#f5ca69]">
                A / D
              </kbd>
              <span>Walk</span>
            </span>

            <span className="h-4 w-px bg-[#4a3632]" />

            <button
              type="button"
              onClick={onKhalasiInteract}
              className="flex cursor-pointer items-center gap-1.5 rounded-lg px-2 py-0.5 hover:bg-[#3a282a]"
            >
              <kbd className="font-mono-num rounded border border-[#73574b] bg-[#f4be55] px-1.5 py-0.5 text-[0.65rem] font-black text-[#231618]">
                E
              </kbd>
              <span>Fare / Help</span>
            </button>

            <span className="h-4 w-px bg-[#4a3632]" />

            <button
              type="button"
              onClick={onKhalasiCallOut}
              className={`relative flex cursor-pointer items-center gap-1.5 rounded-lg px-2 py-0.5 hover:bg-[#3a282a] ${
                isRivalRace
                  ? 'bg-[#5c2220] text-[#ffb4ad]'
                  : callCoolingDown
                    ? 'opacity-60'
                    : ''
              }`}
            >
              <ShoutRing state={state} />
              <kbd className="font-mono-num rounded border border-[#73574b] bg-[#362628] px-1.5 py-0.5 text-[0.65rem] font-extrabold text-[#f5ca69]">
                C
              </kbd>
              <span>
                {isRivalRace ? 'Shout!' : 'Call'}
              </span>
            </button>

            <span className="h-4 w-px bg-[#4a3632]" />

            <button
              type="button"
              onClick={onKhalasiSlapRoof}
              className={`flex cursor-pointer items-center gap-1.5 rounded-lg px-2 py-0.5 hover:bg-[#3a282a] ${
                isTrafficCheck ? 'bg-[#5c2220] text-[#ffb4ad]' : ''
              }`}
            >
              <kbd className="font-mono-num rounded border border-[#73574b] bg-[#9e352c] px-1.5 py-0.5 text-[0.65rem] font-extrabold text-[#fff4e6]">
                Space
              </kbd>
              <span>
                {isTrafficCheck
                  ? 'Close Door!'
                  : state.atStop
                    ? `${thakThak} (Go)`
                    : `${thakThak} (Stop)`}
              </span>
            </button>
          </div>
        </div>
      </>
    );
  }

  // Playable Driver Mode Dashboard Controls
  const train = state.career.training;
  const showTrainingHint = !train.completed;

  return (
    <div
      className="pointer-events-none absolute right-1.5 bottom-1.5 left-1.5 z-20 flex flex-nowrap items-center justify-between gap-1 sm:right-3 sm:bottom-3 sm:left-3 sm:gap-2"
      aria-label="Driver cabin controls"
      data-testid="driver-controls-bar"
    >
      {/* Left: Speedometer + AI Khalasi status + Role toggle */}
      <div className="pointer-events-auto flex items-center gap-1.5 rounded-lg border border-[#5c4239] bg-[#241819]/92 px-2 py-1 text-[#f6ead4] sm:gap-2 sm:rounded-xl sm:px-3 sm:py-2">
        <div className="flex items-center gap-1">
          <Gauge className="h-3.5 w-3.5 text-[#f5ca69] sm:h-4 sm:w-4" />
          <span className="font-mono-num text-xs font-extrabold text-[#fff4e0] sm:text-base">
            {speedKmh} <span className="hidden text-[10px] font-semibold text-[#cbb79e] sm:inline">km/h</span>
          </span>
        </div>
        <div className="hidden h-5 w-px bg-[#4a3632] sm:block" />
        <div className="hidden text-[11px] text-[#dfd0ba] sm:block">
          {showTrainingHint ? (
            <span>
              Training: <strong className="font-mono-num text-[#f5ca69]">{train.smoothStops}/3</strong> stops ·{' '}
              <strong className="font-mono-num text-[#f5ca69]">{train.cleanDepartures}/3</strong> starts
            </span>
          ) : (
            <span>
              {formatNepali('कान्छा खलासी', script)} active · {state.khalasiMoving ? 'walking aisle' : 'watching cabin'}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onSwitchRole}
          className="cursor-pointer rounded-md border border-[#6e5248] bg-[#362628] px-1.5 py-0.5 text-[10px] font-bold text-[#f3e3ca] hover:bg-[#4a3538] sm:px-2 sm:py-1 sm:text-[11px]"
        >
          <span className="sm:hidden">Khalasi</span>
          <span className="hidden sm:inline">Khalasi Mode</span>
        </button>
      </div>

      {/* Right: Door, Horn, Brake, Throttle (hold-friendly for mouse, touch, and W/S/Space/H keys) */}
      <div className="pointer-events-auto flex items-center gap-1 sm:gap-2">
        <button
          type="button"
          data-testid="driver-door-btn"
          onClick={onToggleDoor}
          className={`flex h-9 cursor-pointer items-center gap-1 rounded-lg border-2 px-2 text-[11px] font-extrabold sm:h-11 sm:gap-1.5 sm:px-3 sm:text-xs ${
            doorIsOpen
              ? 'border-[#3a6b4c] bg-[#2e6b43] text-[#f4fae8]'
              : 'border-[#5c4239] bg-[#241819]/92 text-[#f6ead4] hover:border-[#f4be55]'
          }`}
          title="Open/Close Door (Space)"
        >
          <DoorOpen className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
          <span className="hidden sm:inline">{doorIsOpen ? 'Close' : 'Door'}</span>
          <kbd className="font-mono-num hidden rounded bg-black/30 px-1 py-0.5 text-[10px] [@media(hover:hover)_and_(pointer:fine)]:inline">
            Space
          </kbd>
        </button>

        <button
          type="button"
          data-testid="driver-horn-btn"
          onClick={onSoundHorn}
          className="flex h-9 cursor-pointer items-center gap-1 rounded-lg border-2 border-[#5c4239] bg-[#241819]/92 px-2 text-[11px] font-extrabold text-[#f5ca69] hover:border-[#f4be55] sm:h-11 sm:px-3 sm:text-xs"
          title="Bus Horn (H)"
        >
          <Volume2 className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
          <span className="hidden sm:inline">Horn</span>
          <kbd className="font-mono-num hidden rounded bg-black/30 px-1 py-0.5 text-[10px] [@media(hover:hover)_and_(pointer:fine)]:inline">
            H
          </kbd>
        </button>

        <button
          type="button"
          data-testid="driver-brake-btn"
          onPointerDown={() => onBrakeChange(true)}
          onPointerUp={() => onBrakeChange(false)}
          onPointerLeave={() => onBrakeChange(false)}
          onPointerCancel={() => onBrakeChange(false)}
          className={`flex h-9 min-w-[52px] cursor-pointer items-center justify-center gap-1 rounded-lg border-2 px-2 text-[11px] font-extrabold sm:h-11 sm:min-w-[68px] sm:px-3 sm:text-xs ${
            state.driverInput.brake
              ? 'border-[#ff8b7d] bg-[#c94236] text-white'
              : 'border-[#6e2d27] bg-[#8f3028] text-[#fff2eb] hover:bg-[#a8382e]'
          }`}
          title="Hold Brake (S / Down)"
        >
          <span>BRAKE</span>
          <kbd className="font-mono-num hidden rounded bg-black/25 px-1 py-0.5 text-[10px] [@media(hover:hover)_and_(pointer:fine)]:inline">
            S
          </kbd>
        </button>

        <button
          type="button"
          data-testid="driver-gas-btn"
          onPointerDown={() => onThrottleChange(true)}
          onPointerUp={() => onThrottleChange(false)}
          onPointerLeave={() => onThrottleChange(false)}
          onPointerCancel={() => onThrottleChange(false)}
          className={`flex h-9 min-w-[52px] cursor-pointer items-center justify-center gap-1 rounded-lg border-2 px-2 text-[11px] font-extrabold sm:h-11 sm:min-w-[74px] sm:px-3 sm:text-xs ${
            state.driverInput.throttle
              ? 'border-[#fff2cc] bg-[#ffcf6e] text-[#231618]'
              : 'border-[#3c2924] bg-[#f4be55] text-[#231618] hover:bg-[#ffcf6e]'
          }`}
          title="Hold Gas (W / Up)"
        >
          <span>GAS</span>
          <kbd className="font-mono-num hidden rounded bg-black/15 px-1 py-0.5 text-[10px] [@media(hover:hover)_and_(pointer:fine)]:inline">
            W
          </kbd>
        </button>
      </div>
    </div>
  );
}
