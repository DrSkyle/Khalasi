import { Award, Bus, Cat, Check, ShieldCheck, X } from 'lucide-react';
import {
  BUS_TIERS,
  DRIVER_CAREER_COSTS,
  NEPALI_MONTHS,
} from '../game/data/routes';
import type { GameSettings, GameState } from '../game/types';

interface CareerGarageModalProps {
  state: GameState;
  onClose: () => void;
  onBuyBus: (tierIndex: number) => void;
  onBuyLicense: () => void;
  onBuyOwnBus: () => void;
}

export function CareerGarageModal({
  state,
  onClose,
  onBuyBus,
  onBuyLicense,
  onBuyOwnBus,
}: CareerGarageModalProps) {
  const monthName = NEPALI_MONTHS[(state.month - 1) % NEPALI_MONTHS.length];
  const yearsUntilRetire = Math.max(0, 60 - state.driver.age);

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Bus Fleet and Driver Career"
    >
      <div className="ticket-panel flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl">
        <div className="flex items-center justify-between border-b-2 border-[#3c2924] bg-[#2a1d1e] px-5 py-4 text-[#f6ead4]">
          <div>
            <div className="text-xs font-semibold text-[#f4be55]">
              {monthName} · Year {state.year} · Saved: Rs.{' '}
              {state.cash.toLocaleString()} · Honesty {state.honestyScore}%
            </div>
            <h2 className="font-pixel text-2xl text-[#fff5e2]">
              Khalasi Career &amp; Bus Fleet
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Career and Bus Fleet"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-[#6e5248] bg-[#3d2a2c] text-[#f6ead4] hover:bg-[#52393b]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="warm-scroll flex-1 space-y-5 overflow-y-auto p-5">
          {/* Aging & Driver Story */}
          <div className="rounded-lg border border-[#c7a983] bg-[#ebd8ba] p-3.5 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 font-bold text-[#2b1b18]">
              <span>
                Driver: {state.driver.name} (Age {state.driver.age}) · Trust{' '}
                {state.driver.trust}%
              </span>
              <span className="font-mono-num text-xs text-[#694635]">
                Fares: {state.totalFaresCollected} · Lies slipped:{' '}
                {state.totalLiesSucceeded} · Caught: {state.totalLiesCaught}
              </span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[#4f362c]">
              {state.driver.retired
                ? 'Maila Dai retired at Age 60 and passed the wheel to Raju Dai. Keep saving for your own microbus to become the Driver.'
                : `Each full Kathmandu loop advances 1 in-game month. Maila Dai retires in ${yearsUntilRetire} year(s) at Age 60 and gifts Rs. 1,500 toward your License.`}
            </p>
          </div>

          {/* Bus Fleet Upgrades */}
          <div>
            <h3 className="mb-2.5 flex items-center gap-2 text-xs font-extrabold tracking-wide text-[#2b1b18] uppercase">
              <Bus className="h-4 w-4 text-[#9e352c]" />
              Microbus Fleet
            </h3>
            <div className="grid gap-2.5 sm:grid-cols-3">
              {BUS_TIERS.map((tier, idx) => {
                const owned = idx <= state.busTierIndex;
                const isNext = idx === state.busTierIndex + 1;
                const canAfford = state.cash >= tier.cost;
                return (
                  <div
                    key={tier.id}
                    className={`flex flex-col justify-between rounded-lg border-2 p-3 ${
                      owned
                        ? 'border-[#3a6b4c] bg-[#e0ebd8]'
                        : 'border-[#bfa586] bg-[#faf2e3]'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-sm font-extrabold text-[#241618]">
                          {tier.name}
                        </span>
                        {owned && (
                          <Check className="h-4 w-4 shrink-0 text-[#2e6b43]" />
                        )}
                      </div>
                      <p className="mt-1 text-xs leading-snug text-[#543c32]">
                        {tier.subtitle}
                      </p>
                    </div>

                    <div className="mt-3">
                      {owned ? (
                        <div className="rounded bg-[#2e6b43] py-1.5 text-center text-xs font-bold text-[#f4fae8]">
                          {idx === state.busTierIndex ? 'Current Bus' : 'Owned'}
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={!isNext || !canAfford}
                          onClick={() => onBuyBus(idx)}
                          className="font-mono-num w-full cursor-pointer rounded-md border-2 border-[#3c2924] bg-[#f4be55] py-1.5 text-xs font-extrabold text-[#241618] hover:bg-[#ffcf6e] disabled:cursor-not-allowed disabled:bg-[#d8cab3] disabled:text-[#786557]"
                        >
                          {isNext
                            ? `Upgrade · Rs. ${tier.cost.toLocaleString()}`
                            : `Rs. ${tier.cost.toLocaleString()}`}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Driver Goal */}
          <div>
            <h3 className="mb-2.5 flex items-center gap-2 text-xs font-extrabold tracking-wide text-[#2b1b18] uppercase">
              <Award className="h-4 w-4 text-[#b3533a]" />
              Long-Term Goal: Become the Driver
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="flex flex-col justify-between rounded-lg border-2 border-[#b5946e] bg-[#faf2e3] p-3.5">
                <div>
                  <div className="flex items-center gap-2 text-sm font-extrabold text-[#241618]">
                    <ShieldCheck className="h-4 w-4 text-[#2d7a78]" />
                    <span>1. Driving License</span>
                  </div>
                  <p className="mt-1 text-xs text-[#543c32]">
                    Pass the Kathmandu heavy-vehicle trial.
                  </p>
                </div>
                <div className="mt-3">
                  {state.hasLicense ? (
                    <div className="rounded bg-[#2e6b43] py-2 text-center text-xs font-extrabold text-white">
                      License Earned
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={state.cash < DRIVER_CAREER_COSTS.drivingLicense}
                      onClick={onBuyLicense}
                      className="font-mono-num w-full cursor-pointer rounded-md border-2 border-[#3c2924] bg-[#f4be55] py-2 text-xs font-extrabold text-[#241618] hover:bg-[#ffcf6e] disabled:cursor-not-allowed disabled:bg-[#d8cab3] disabled:text-[#786557]"
                    >
                      Take Trial · Rs.{' '}
                      {DRIVER_CAREER_COSTS.drivingLicense.toLocaleString()}
                    </button>
                  )}
                </div>
              </div>

              <div className="flex flex-col justify-between rounded-lg border-2 border-[#b5946e] bg-[#faf2e3] p-3.5">
                <div>
                  <div className="flex items-center gap-2 text-sm font-extrabold text-[#241618]">
                    <Award className="h-4 w-4 text-[#c94c38]" />
                    <span>2. Buy Your Own Microbus</span>
                  </div>
                  <p className="mt-1 text-xs text-[#543c32]">
                    Take the wheel as Driver-Owner and unlock the Driver chapter.
                  </p>
                </div>
                <div className="mt-3">
                  <button
                    type="button"
                    disabled={
                      !state.hasLicense ||
                      state.ownsBus ||
                      state.cash < DRIVER_CAREER_COSTS.ownMicrobus
                    }
                    onClick={onBuyOwnBus}
                    className="font-mono-num w-full cursor-pointer rounded-md border-2 border-[#3c2924] bg-[#c94c38] py-2 text-xs font-extrabold text-[#fff6eb] hover:bg-[#de5b47] disabled:cursor-not-allowed disabled:bg-[#d8cab3] disabled:text-[#786557]"
                  >
                    {!state.hasLicense
                      ? 'Needs License First'
                      : `Become Driver · Rs. ${DRIVER_CAREER_COSTS.ownMicrobus.toLocaleString()}`}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

interface PauseModalProps {
  settings: GameSettings;
  onResume: () => void;
  onUpdateSettings: (patch: Partial<GameSettings>) => void;
  onResetCareer: () => void;
  onBackToTitle: () => void;
}

export function PauseModal({
  settings,
  onResume,
  onUpdateSettings,
  onResetCareer,
  onBackToTitle,
}: PauseModalProps) {
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Game paused"
    >
      <div className="ticket-panel w-full max-w-md rounded-xl p-6">
        <h2 className="font-pixel text-3xl text-[#241618]">Route Paused</h2>
        <p className="mt-1 text-xs text-[#5e4439]">
          Progress saves automatically.
        </p>

        <div className="mt-4 space-y-3 rounded-lg border border-[#c7a983] bg-[#ebd8ba] p-3.5 text-sm">
          <div className="flex items-center justify-between gap-3 font-semibold">
            <span>Nepali Script</span>
            <div className="flex overflow-hidden rounded-md border border-[#8c705c] bg-[#fdf5e6] text-xs font-extrabold">
              <button
                type="button"
                onClick={() => onUpdateSettings({ nepaliScript: 'roman' })}
                className={`cursor-pointer px-2.5 py-1 ${
                  (settings.nepaliScript ?? 'roman') === 'roman'
                    ? 'bg-[#2a1d1e] text-[#f5ca69]'
                    : 'text-[#5e4439] hover:bg-[#efe1ca]'
                }`}
              >
                Roman
              </button>
              <button
                type="button"
                onClick={() => onUpdateSettings({ nepaliScript: 'devanagari' })}
                className={`cursor-pointer px-2.5 py-1 ${
                  settings.nepaliScript === 'devanagari'
                    ? 'bg-[#2a1d1e] text-[#f5ca69]'
                    : 'text-[#5e4439] hover:bg-[#efe1ca]'
                }`}
              >
                नेपाली
              </button>
            </div>
          </div>
          <label className="flex items-center justify-between gap-3 font-semibold">
            <span>Master Volume</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.muted ? 0 : settings.masterVolume}
              onChange={(e) =>
                onUpdateSettings({
                  masterVolume: Number(e.target.value),
                  muted: Number(e.target.value) === 0,
                })
              }
              className="w-36 accent-[#9e352c]"
            />
          </label>
          <label className="flex items-center justify-between gap-3 font-semibold">
            <span>Sound Effects</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.sfxVolume}
              onChange={(e) =>
                onUpdateSettings({ sfxVolume: Number(e.target.value) })
              }
              className="w-36 accent-[#9e352c]"
            />
          </label>
          <label className="flex cursor-pointer items-center justify-between gap-3 font-semibold">
            <span>Reduced Motion</span>
            <input
              type="checkbox"
              checked={settings.reducedMotion}
              onChange={(e) =>
                onUpdateSettings({ reducedMotion: e.target.checked })
              }
              className="h-4 w-4 accent-[#9e352c]"
            />
          </label>
        </div>

        <div className="mt-5 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full cursor-pointer rounded-lg border-2 border-[#3c2924] bg-[#f4be55] py-2.5 text-sm font-extrabold text-[#241618] hover:bg-[#ffcf6e]"
          >
            Resume Route
          </button>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onBackToTitle}
              className="cursor-pointer rounded-lg border border-[#8c705c] bg-[#efe1ca] py-2 text-xs font-bold text-[#3b2824] hover:bg-[#e5d2b5]"
            >
              Title Screen
            </button>
            <button
              type="button"
              onClick={onResetCareer}
              className="cursor-pointer rounded-lg border border-[#8f3830] bg-[#f5dad4] py-2 text-xs font-bold text-[#7d241d] hover:bg-[#edc7be]"
            >
              Reset Career
            </button>
          </div>
          <a
            href="https://www.app.reffero.com/skyyy"
            target="_blank"
            rel="noopener noreferrer"
            className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#8c705c] bg-[#f7ebd4] py-2 text-xs font-bold text-[#3b2824] hover:border-[#3c2924] hover:bg-[#efe1ca]"
          >
            <Cat className="h-3.5 w-3.5 text-[#9e352c]" />
            <span>Chiya with Dev</span>
          </a>
        </div>
      </div>
    </div>
  );
}

interface DriverPromotedModalProps {
  state: GameState;
  onContinueEndless: () => void;
  onStartNewCareer: () => void;
}

export function DriverPromotedModal({
  state,
  onContinueEndless,
  onStartNewCareer,
}: DriverPromotedModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Promoted to Kathmandu Microbus Driver"
    >
      <div className="ticket-panel w-full max-w-lg rounded-xl p-6 text-center">
        <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full border-2 border-[#3c2924] bg-[#f4be55] text-[#241618]">
          <Award className="h-8 w-8" />
        </div>
        <div className="text-xs font-extrabold tracking-widest text-[#9e352c] uppercase">
          Khalasi Arc Complete
        </div>
        <h2 className="font-pixel mt-1 text-4xl text-[#241618]">
          YOU ARE THE DRIVER!
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-[#4f362c]">
          After {state.year} year(s) and {state.lapsCompleted} laps across
          Kathmandu Valley, you earned your License and bought your own
          microbus.
        </p>

        <div className="mt-4 grid grid-cols-3 gap-2 rounded-lg border border-[#c7a983] bg-[#ebd8ba] p-3 text-center">
          <div>
            <div className="text-[11px] font-bold text-[#694635]">LIFETIME</div>
            <div className="font-mono-num text-base font-extrabold text-[#241618]">
              Rs. {state.lifetimeEarned.toLocaleString()}
            </div>
          </div>
          <div>
            <div className="text-[11px] font-bold text-[#694635]">FARES</div>
            <div className="font-mono-num text-base font-extrabold text-[#241618]">
              {state.totalFaresCollected}
            </div>
          </div>
          <div>
            <div className="text-[11px] font-bold text-[#694635]">HONESTY</div>
            <div className="font-mono-num text-base font-extrabold text-[#241618]">
              {state.honestyScore}%
            </div>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={onContinueEndless}
            className="cursor-pointer rounded-lg border-2 border-[#3c2924] bg-[#f4be55] px-5 py-2.5 text-sm font-extrabold text-[#241618] hover:bg-[#ffcf6e]"
          >
            Keep Cruising
          </button>
          <button
            type="button"
            onClick={onStartNewCareer}
            className="cursor-pointer rounded-lg border border-[#6e5248] bg-[#efe1ca] px-5 py-2.5 text-sm font-bold text-[#2b1b18] hover:bg-[#e5d2b5]"
          >
            New Career
          </button>
        </div>
      </div>
    </div>
  );
}
