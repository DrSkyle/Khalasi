import {
  Award,
  Bus,
  Check,
  Heart,
  Lock,
  MessageCircle,
  Paintbrush,
  ShieldCheck,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { useState } from 'react';
import {
  BUS_TIERS,
  DRIVER_CAREER_COSTS,
  NEPALI_MONTHS,
} from '../game/data/routes';
import {
  CAREER_STAGES,
  getCareerStageDef,
  getNextMilestoneHint,
  isDriverModeEarned,
} from '../game/systems/careerSystem';
import {
  BUS_PAINTS,
  UPGRADE_DEFS,
  getRepairCost,
  getUpgradeCost,
} from '../game/systems/garageSystem';
import { RECURRING_REGULARS } from '../game/systems/recurringPassengers';
import type {
  BusPaintId,
  GameState,
  PlayerRole,
  UpgradeCategory,
} from '../game/types';

export type CareerGarageTab = 'career' | 'garage' | 'regulars';

interface CareerGarageModalProps {
  state: GameState;
  initialTab?: CareerGarageTab;
  onClose: () => void;
  onBuyBus: (tierIndex: number) => void;
  onBuyLicense: () => void;
  onBuyOwnBus: () => void;
  onPurchaseUpgrade: (category: UpgradeCategory) => void;
  onRepairBus: (mode: 'mechanical' | 'wash' | 'full') => void;
  onSetPaint: (paintId: BusPaintId) => void;
  onRenameBus: (name: string) => void;
  onSetRole: (role: PlayerRole, forcePractice?: boolean) => void;
}

export function CareerGarageModal({
  state,
  initialTab = 'career',
  onClose,
  onBuyBus,
  onBuyLicense,
  onBuyOwnBus,
  onPurchaseUpgrade,
  onRepairBus,
  onSetPaint,
  onRenameBus: _onRenameBus,
  onSetRole,
}: CareerGarageModalProps) {
  const [tab, setTab] = useState<CareerGarageTab>(initialTab);
  const [roleFeedback, setRoleFeedback] = useState<string | null>(null);

  const monthName = NEPALI_MONTHS[(state.month - 1) % NEPALI_MONTHS.length];
  const currentStageDef = getCareerStageDef(state.career.stage);
  const repairInfo = getRepairCost(state.condition);
  const driverUnlocked = isDriverModeEarned(state);

  const handleRoleToggle = (targetRole: PlayerRole) => {
    if (targetRole === 'driver' && !driverUnlocked) {
      setRoleFeedback(
        `Locked! Reach Stage 4 (Driver Training: 900 XP, 72 Rep, 65 Journeys) or buy your Driving License (Rs. ${DRIVER_CAREER_COSTS.drivingLicense.toLocaleString()}).`
      );
      return;
    }
    onSetRole(targetRole, false);
    setRoleFeedback(
      targetRole === 'driver'
        ? 'Behind the wheel! Close modal to drive with W/S or on-screen pedals.'
        : 'Back in the cabin as Khalasi!'
    );
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Career, Garage and Kathmandu Regulars"
      data-testid="career-garage-modal"
    >
      <div className="ticket-panel flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b-2 border-[#3c2924] bg-[#2a1d1e] px-5 py-4 text-[#f6ead4]">
          <div>
            <div className="font-mono-num text-xs font-semibold text-[#f4be55]">
              {monthName} · Year {state.year} · Rs. {state.cash.toLocaleString()} ·{' '}
              {currentStageDef.nepaliTitle} · Rep {state.career.reputation}%
            </div>
            <h2 className="font-pixel text-2xl text-[#fff5e2]">
              Career, Garage &amp; Crew
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Career and Garage"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-[#6e5248] bg-[#3d2a2c] text-[#f6ead4] hover:bg-[#52393b]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* 3 Clean Tabs */}
        <div className="flex border-b border-[#c7a983] bg-[#ebd8ba] px-4 pt-2">
          <button
            type="button"
            data-testid="tab-career"
            onClick={() => setTab('career')}
            className={`flex cursor-pointer items-center gap-1.5 rounded-t-lg px-4 py-2 text-xs font-extrabold ${
              tab === 'career'
                ? 'border-t-2 border-r border-l border-[#3c2924] bg-[#fdf5e6] text-[#241618]'
                : 'text-[#5e4439] hover:text-[#241618]'
            }`}
          >
            <Award className="h-3.5 w-3.5" />
            <span>Career &amp; Driving</span>
          </button>
          <button
            type="button"
            data-testid="tab-garage"
            onClick={() => setTab('garage')}
            className={`flex cursor-pointer items-center gap-1.5 rounded-t-lg px-4 py-2 text-xs font-extrabold ${
              tab === 'garage'
                ? 'border-t-2 border-r border-l border-[#3c2924] bg-[#fdf5e6] text-[#241618]'
                : 'text-[#5e4439] hover:text-[#241618]'
            }`}
          >
            <Wrench className="h-3.5 w-3.5" />
            <span>Garage ({repairInfo.averageCondition}%)</span>
          </button>
          <button
            type="button"
            data-testid="tab-regulars"
            onClick={() => setTab('regulars')}
            className={`flex cursor-pointer items-center gap-1.5 rounded-t-lg px-4 py-2 text-xs font-extrabold ${
              tab === 'regulars'
                ? 'border-t-2 border-r border-l border-[#3c2924] bg-[#fdf5e6] text-[#241618]'
                : 'text-[#5e4439] hover:text-[#241618]'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            <span>Kathmandu Regulars</span>
          </button>
        </div>

        {/* Body */}
        <div className="warm-scroll flex-1 space-y-5 overflow-y-auto p-5">
          {tab === 'career' && (
            <>
              {/* Active Role & Driver Mode Switcher */}
              <div className="rounded-lg border-2 border-[#3c2924] bg-[#ebd8ba] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-bold tracking-wide text-[#694635] uppercase">
                      Active Role · {currentStageDef.nepaliTitle} ({currentStageDef.title})
                    </div>
                    <div className="font-mono-num mt-0.5 text-sm font-extrabold text-[#241618]">
                      XP: {state.career.xp} · Reputation: {state.career.reputation}% · Loops:{' '}
                      {state.career.routeLoopsCompleted}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleRoleToggle('khalasi')}
                      className={`cursor-pointer rounded-md border-2 px-3 py-1.5 text-xs font-extrabold ${
                        state.career.role === 'khalasi'
                          ? 'border-[#2e6b43] bg-[#2e6b43] text-white'
                          : 'border-[#8c705c] bg-[#faf2e3] text-[#241618]'
                      }`}
                    >
                      Khalasi Mode
                    </button>
                    <button
                      type="button"
                      data-testid="switch-driver-mode-btn"
                      disabled={!driverUnlocked}
                      onClick={() => handleRoleToggle('driver')}
                      className={`inline-flex items-center gap-1.5 rounded-md border-2 px-3 py-1.5 text-xs font-extrabold ${
                        !driverUnlocked
                          ? 'cursor-not-allowed border-[#b5946e] bg-[#dfd0ba] text-[#786557]'
                          : state.career.role === 'driver'
                            ? 'cursor-pointer border-[#3c2924] bg-[#f4be55] text-[#241618]'
                            : 'cursor-pointer border-[#3c2924] bg-[#9e352c] text-[#fff4e6] hover:bg-[#b83e34]'
                      }`}
                    >
                      {!driverUnlocked && <Lock className="h-3.5 w-3.5" />}
                      <span>
                        {driverUnlocked ? 'Drive Microbus' : 'Driver Mode (Locked)'}
                      </span>
                    </button>
                  </div>
                </div>
                <p className="mt-2 text-xs text-[#4f362c]">
                  {roleFeedback ?? getNextMilestoneHint(state)}
                </p>
                {driverUnlocked && (
                  <div className="font-mono-num mt-2 flex flex-wrap gap-3 text-[11px] font-bold text-[#5e4439]">
                    <span>Smooth Stops: {state.career.training.smoothStops}/3</span>
                    <span>Clean Starts: {state.career.training.cleanDepartures}/3</span>
                    <span>
                      Safe Drive: {Math.round(state.career.training.safeCruisingSeconds)}/25s
                    </span>
                  </div>
                )}
              </div>

              {/* 6-Stage Career Ladder */}
              <div>
                <h3 className="mb-2 text-xs font-extrabold tracking-wide text-[#2b1b18] uppercase">
                  6-Stage Kathmandu Transport Career
                </h3>
                <div className="grid gap-2 sm:grid-cols-2">
                  {CAREER_STAGES.map((stage) => {
                    const reached = stage.order <= currentStageDef.order;
                    const isCurrent = stage.id === currentStageDef.id;
                    return (
                      <div
                        key={stage.id}
                        className={`rounded-lg border-2 p-3 ${
                          isCurrent
                            ? 'border-[#9e352c] bg-[#f7e7c8]'
                            : reached
                              ? 'border-[#3a6b4c] bg-[#e0ebd8]'
                              : 'border-[#c7a983] bg-[#faf2e3] opacity-85'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-extrabold text-[#241618]">
                            {stage.order + 1}. {stage.nepaliTitle} · {stage.title}
                          </span>
                          {reached && <Check className="h-4 w-4 text-[#2e6b43]" />}
                        </div>
                        <p className="mt-1 text-[11px] leading-snug text-[#4f362c]">
                          {stage.tagline}
                        </p>
                        <div className="mt-1.5 text-[10px] font-bold text-[#694635]">
                          {stage.requirementsSummary}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* License & Bus Ownership Milestones */}
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="flex flex-col justify-between rounded-lg border-2 border-[#b5946e] bg-[#faf2e3] p-3.5">
                  <div>
                    <div className="flex items-center gap-2 text-sm font-extrabold text-[#241618]">
                      <ShieldCheck className="h-4 w-4 text-[#2d7a78]" />
                      <span>1. Heavy-Vehicle Driving License</span>
                    </div>
                    <p className="mt-1 text-xs text-[#543c32]">
                      Pass the Kathmandu trial to become a licensed driver.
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
                        Take Trial · Rs. {DRIVER_CAREER_COSTS.drivingLicense.toLocaleString()}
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
                      Become a Bus Operator (बस सञ्चालक) with highest route share &amp; full ownership.
                    </p>
                  </div>
                  <div className="mt-3">
                    {state.ownsBus ? (
                      <div className="rounded bg-[#2e6b43] py-2 text-center text-xs font-extrabold text-white">
                        Microbus Owner-Operator
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={
                          !state.hasLicense ||
                          state.cash < DRIVER_CAREER_COSTS.ownMicrobus
                        }
                        onClick={onBuyOwnBus}
                        className="font-mono-num w-full cursor-pointer rounded-md border-2 border-[#3c2924] bg-[#c94c38] py-2 text-xs font-extrabold text-[#fff6eb] hover:bg-[#de5b47] disabled:cursor-not-allowed disabled:bg-[#d8cab3] disabled:text-[#786557]"
                      >
                        {!state.hasLicense
                          ? 'Needs License First'
                          : `Buy Bus · Rs. ${DRIVER_CAREER_COSTS.ownMicrobus.toLocaleString()}`}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </>
          )}

          {tab === 'garage' && (
            <>
              <div className="rounded-lg border border-[#2e6b43] bg-[#e0ebd8] px-3.5 py-2 text-xs font-semibold text-[#234a31]">
                Pro Tip: Spending cash on upgrades <strong>never</strong> lowers
                your Weekly or All-Time Leaderboard score — upgraded &amp;
                repaired buses earn up to <strong>2×–3× faster</strong>!
              </div>

              {/* Vehicle Condition & Maintenance */}
              <div className="rounded-lg border-2 border-[#b5946e] bg-[#ebd8ba] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-extrabold tracking-wide text-[#241618] uppercase">
                      Vehicle Condition &amp; Maintenance
                    </h3>
                    <p className="text-[11px] text-[#5e4439]">
                      Worn brakes, tyres, and engine reduce handling and monsoon grip.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      disabled={repairInfo.mechanicalCost <= 0 || state.cash < repairInfo.mechanicalCost}
                      onClick={() => onRepairBus('mechanical')}
                      className="font-mono-num cursor-pointer rounded-md border border-[#3c2924] bg-[#f4be55] px-2.5 py-1.5 text-[11px] font-extrabold text-[#241618] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Service · Rs. {repairInfo.mechanicalCost}
                    </button>
                    <button
                      type="button"
                      disabled={repairInfo.washCost <= 0 || state.cash < repairInfo.washCost}
                      onClick={() => onRepairBus('wash')}
                      className="font-mono-num cursor-pointer rounded-md border border-[#3c2924] bg-[#faf2e3] px-2.5 py-1.5 text-[11px] font-extrabold text-[#241618] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Wash · Rs. {repairInfo.washCost}
                    </button>
                    <button
                      type="button"
                      disabled={repairInfo.totalCost <= 0 || state.cash < repairInfo.totalCost}
                      onClick={() => onRepairBus('full')}
                      className="font-mono-num cursor-pointer rounded-md border border-[#2e6b43] bg-[#2e6b43] px-2.5 py-1.5 text-[11px] font-extrabold text-white disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Full · Rs. {repairInfo.totalCost}
                    </button>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-5 gap-2">
                  {(
                    [
                      ['Engine', state.condition.engine],
                      ['Brakes', state.condition.brakes],
                      ['Tyres', state.condition.tyres],
                      ['Susp.', state.condition.suspension],
                      ['Clean', state.condition.cleanliness],
                    ] as const
                  ).map(([label, val]) => {
                    const rounded = Math.round(val);
                    return (
                      <div key={label} className="rounded bg-[#faf2e3] p-2 text-center">
                        <div className="text-[10px] font-bold text-[#694635]">{label}</div>
                        <div
                          className={`font-mono-num text-xs font-extrabold ${
                            rounded < 50 ? 'text-[#9e352c]' : 'text-[#241618]'
                          }`}
                        >
                          {rounded}%
                        </div>
                        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#e3d1b4]">
                          <div
                            className={`h-full ${rounded < 50 ? 'bg-[#c94c38]' : 'bg-[#2e6b43]'}`}
                            style={{ width: `${rounded}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 9 Real Mechanical & Cabin Upgrades */}
              <div>
                <h3 className="mb-2 flex items-center gap-1.5 text-xs font-extrabold tracking-wide text-[#2b1b18] uppercase">
                  <Wrench className="h-4 w-4 text-[#9e352c]" />
                  <span>9 Workshop Upgrades (Real Physics &amp; Gameplay Effects)</span>
                </h3>
                <div className="grid gap-2.5 sm:grid-cols-3">
                  {UPGRADE_DEFS.map((u) => {
                    const lv = state.upgrades[u.id] ?? 0;
                    const nextCost = getUpgradeCost(u.id, lv);
                    const canAfford = nextCost !== null && state.cash >= nextCost;
                    return (
                      <div
                        key={u.id}
                        className="flex flex-col justify-between rounded-lg border-2 border-[#bfa586] bg-[#faf2e3] p-3"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-xs font-extrabold text-[#241618]">
                              {u.nepaliName} · {u.name}
                            </span>
                            <span className="font-mono-num rounded bg-[#2a1d1e] px-1.5 py-0.5 text-[10px] font-bold text-[#f5ca69]">
                              Lv {lv}/3
                            </span>
                          </div>
                          <p className="mt-1 text-[11px] leading-snug text-[#543c32]">
                            {u.description}
                          </p>
                          <div className="mt-1 text-[10px] font-bold text-[#2e6b43]">
                            {lv < 3 ? `Next: ${u.effectSummary[lv]}` : `Max: ${u.effectSummary[2]}`}
                          </div>
                        </div>
                        <div className="mt-2.5">
                          {nextCost === null ? (
                            <div className="rounded bg-[#2e6b43] py-1.5 text-center text-[11px] font-bold text-white">
                              Maxed Out
                            </div>
                          ) : (
                            <button
                              type="button"
                              data-testid={`upgrade-${u.id}`}
                              disabled={!canAfford}
                              onClick={() => onPurchaseUpgrade(u.id)}
                              className="font-mono-num w-full cursor-pointer rounded-md border-2 border-[#3c2924] bg-[#f4be55] py-1.5 text-[11px] font-extrabold text-[#241618] hover:bg-[#ffcf6e] disabled:cursor-not-allowed disabled:bg-[#d8cab3] disabled:text-[#786557]"
                            >
                              Install · Rs. {nextCost.toLocaleString()}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Locked Bus Nameplate & Paint Liveries */}
              <div className="rounded-lg border border-[#c7a983] bg-[#faf2e3] p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#241618] uppercase">
                  <Paintbrush className="h-4 w-4 text-[#9e352c]" />
                  <span>Bus Nameplate &amp; Nepali Paint Liveries</span>
                </div>
                <div className="mt-2 flex items-center justify-between gap-2 rounded-md border border-[#c7a983] bg-[#efe1ca] px-3 py-2 text-xs">
                  <span className="font-extrabold text-[#241618]">
                    {state.customization.busName}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#694635]">
                    <Lock className="h-3 w-3" />
                    Permanent Plate
                  </span>
                </div>

                <div className="mt-3 grid gap-2 sm:grid-cols-5">
                  {BUS_PAINTS.map((p) => {
                    const active = state.customization.paintId === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        disabled={active || state.cash < p.cost}
                        onClick={() => onSetPaint(p.id)}
                        className={`flex cursor-pointer flex-col items-center rounded-lg border-2 p-2 text-center ${
                          active
                            ? 'border-[#2e6b43] bg-[#e0ebd8]'
                            : 'border-[#c7a983] bg-[#fdf5e6] hover:border-[#3c2924] disabled:opacity-55'
                        }`}
                      >
                        <div className="flex h-5 w-full overflow-hidden rounded border border-[#3c2924]">
                          <div className="flex-1" style={{ backgroundColor: p.bodyColor }} />
                          <div className="w-3" style={{ backgroundColor: p.stripeColor }} />
                          <div className="w-2" style={{ backgroundColor: p.trimColor }} />
                        </div>
                        <span className="mt-1 text-[10px] font-extrabold text-[#241618]">
                          {p.nepaliName}
                        </span>
                        <span className="font-mono-num text-[10px] text-[#694635]">
                          {active ? 'Active' : p.cost === 0 ? 'Free' : `Rs. ${p.cost}`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Classic Fleet Body Tiers */}
              <div>
                <h3 className="mb-2 flex items-center gap-1.5 text-xs font-extrabold tracking-wide text-[#2b1b18] uppercase">
                  <Bus className="h-4 w-4 text-[#9e352c]" />
                  <span>Microbus Body Class</span>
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
                          <div className="text-xs font-extrabold text-[#241618]">
                            {tier.name}
                          </div>
                          <p className="mt-1 text-[11px] text-[#543c32]">{tier.subtitle}</p>
                        </div>
                        <div className="mt-2.5">
                          {owned ? (
                            <div className="rounded bg-[#2e6b43] py-1.5 text-center text-[11px] font-bold text-white">
                              {idx === state.busTierIndex ? 'Current Chassis' : 'Owned'}
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={!isNext || !canAfford}
                              onClick={() => onBuyBus(idx)}
                              className="font-mono-num w-full cursor-pointer rounded-md border-2 border-[#3c2924] bg-[#f4be55] py-1.5 text-[11px] font-extrabold text-[#241618] disabled:cursor-not-allowed disabled:bg-[#d8cab3] disabled:text-[#786557]"
                            >
                              Upgrade · Rs. {tier.cost.toLocaleString()}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {tab === 'regulars' && (
            <div className="grid gap-3 sm:grid-cols-2">
              {RECURRING_REGULARS.map((reg) => {
                const mem = state.recurringMemory[reg.id];
                const rel = mem?.relationship ?? 50;
                const enc = mem?.encounters ?? 0;
                const stage = mem?.storyStage ?? 0;
                return (
                  <div
                    key={reg.id}
                    className="rounded-lg border-2 border-[#c7a983] bg-[#faf2e3] p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-extrabold text-[#241618]">
                          {reg.nepaliName}{' '}
                          <span className="text-xs font-semibold text-[#694635]">
                            ({reg.name})
                          </span>
                        </div>
                        <div className="text-[11px] text-[#5e4439]">{reg.occupation}</div>
                      </div>
                      <span className="font-mono-num inline-flex items-center gap-1 rounded bg-[#ebd8ba] px-2 py-0.5 text-[11px] font-extrabold text-[#9e352c]">
                        <Heart className="h-3 w-3" />
                        {rel}%
                      </span>
                    </div>

                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#e3d1b4]">
                      <div
                        className="h-full bg-[#c96249]"
                        style={{ width: `${rel}%` }}
                      />
                    </div>

                    <div className="font-mono-num mt-2 flex items-center justify-between text-[10px] font-bold text-[#694635]">
                      <span>Encounters: {enc}</span>
                      <span>Story: {stage}/3</span>
                    </div>

                    <div className="mt-2 rounded bg-[#f2e5ce] p-2 text-[11px] leading-snug text-[#3d2820]">
                      {stage > 0 ? (
                        <span className="flex items-start gap-1">
                          <MessageCircle className="mt-0.5 h-3 w-3 shrink-0 text-[#b5732b]" />
                          <span>“{reg.storyBeats[stage - 1]}”</span>
                        </span>
                      ) : (
                        <span>
                          Often boards around {reg.preferredStops.join(', ')}. Treat them
                          honestly to unlock their Kathmandu story.
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
