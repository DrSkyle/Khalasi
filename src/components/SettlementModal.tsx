import { CheckCircle2, Cloud, CloudOff, X } from 'lucide-react';
import { getCareerStageDef, getNextMilestoneHint } from '../game/systems/careerSystem';
import type { GameState, JourneySettlement } from '../game/types';

interface SettlementModalProps {
  state: GameState;
  settlement: JourneySettlement;
  syncStatus: 'pending' | 'synced' | 'offline';
  onContinue: () => void;
  onOpenGarage: () => void;
}

export function SettlementModal({
  state,
  settlement,
  syncStatus,
  onContinue,
  onOpenGarage,
}: SettlementModalProps) {
  const stageDef = getCareerStageDef(settlement.careerStageAfter);
  const milestoneHint = getNextMilestoneHint(state);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Journey settlement summary"
      data-testid="settlement-modal"
    >
      <div className="ticket-panel w-full max-w-md overflow-hidden rounded-xl">
        <div className="flex items-center justify-between border-b-2 border-[#3c2924] bg-[#2a1d1e] px-5 py-4 text-[#f6ead4]">
          <div>
            <div className="text-[11px] font-bold tracking-wider text-[#f5ca69] uppercase">
              कलंकी ↔ कोटेश्वर · Loop Complete
            </div>
            <h2 className="font-pixel text-2xl text-[#fff5e2]">
              Journey Settlement
            </h2>
          </div>
          <button
            type="button"
            onClick={onContinue}
            aria-label="Close settlement"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-[#6e5248] bg-[#3d2a2c] text-[#f6ead4] hover:bg-[#52393b]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 p-5 text-[#241618]">
          {/* Transparent Ledger */}
          <div className="space-y-1.5 rounded-lg border border-[#c7a983] bg-[#faf2e3] p-3.5 text-sm">
            <div className="flex justify-between">
              <span className="text-[#5e4439]">Fares Collected ({settlement.passengersServed} riders)</span>
              <span className="font-mono-num font-bold text-[#2e6b43]">
                +Rs. {settlement.faresEarned.toLocaleString()}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#5e4439]">Route Completion Share</span>
              <span className="font-mono-num font-bold text-[#2e6b43]">
                +Rs. {settlement.bonusEarned.toLocaleString()}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#5e4439]">Diesel &amp; Corridor Fuel</span>
              <span className="font-mono-num font-semibold text-[#9e352c]">
                -Rs. {settlement.fuelExpense.toLocaleString()}
              </span>
            </div>
            {settlement.maintenanceExpense > 0 && (
              <div className="flex justify-between">
                <span className="text-[#5e4439]">Garage / Repairs</span>
                <span className="font-mono-num font-semibold text-[#9e352c]">
                  -Rs. {settlement.maintenanceExpense.toLocaleString()}
                </span>
              </div>
            )}
            {settlement.khalasiWageExpense > 0 && (
              <div className="flex justify-between">
                <span className="text-[#5e4439]">Conductor Share</span>
                <span className="font-mono-num font-semibold text-[#9e352c]">
                  -Rs. {settlement.khalasiWageExpense.toLocaleString()}
                </span>
              </div>
            )}
            <div className="mt-2 flex justify-between border-t border-[#c7a983] pt-2 text-base font-extrabold">
              <span>Net Journey Earnings</span>
              <span className="font-mono-num text-[#241618]">
                Rs. {settlement.netEarnings.toLocaleString()}
              </span>
            </div>
          </div>

          {/* Progression & XP */}
          <div className="grid grid-cols-3 gap-2 rounded-lg border border-[#c7a983] bg-[#ebd8ba] p-3 text-center">
            <div>
              <div className="text-[10px] font-bold text-[#694635]">CAREER XP</div>
              <div className="font-mono-num text-sm font-extrabold text-[#2e6b43]">
                +{settlement.xpEarned} XP
              </div>
            </div>
            <div>
              <div className="text-[10px] font-bold text-[#694635]">RANK</div>
              <div className="text-xs font-extrabold text-[#241618]">
                {stageDef.nepaliTitle}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-bold text-[#694635]">BALANCE</div>
              <div className="font-mono-num text-sm font-extrabold text-[#241618]">
                Rs. {state.cash.toLocaleString()}
              </div>
            </div>
          </div>

          <div className="text-xs leading-relaxed text-[#4f362c]">
            {milestoneHint}
          </div>

          {/* Honest Online Sync Status */}
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#5e4439]">
            {syncStatus === 'synced' ? (
              <>
                <Cloud className="h-3.5 w-3.5 text-[#2e6b43]" />
                <span>Verified journey recorded on leaderboard.</span>
              </>
            ) : syncStatus === 'offline' ? (
              <>
                <CloudOff className="h-3.5 w-3.5 text-[#8c5a3c]" />
                <span>Saved locally (leaderboard server offline).</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="h-3.5 w-3.5 text-[#386366]" />
                <span>Recording journey settlement...</span>
              </>
            )}
          </div>

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={onOpenGarage}
              className="flex-1 cursor-pointer rounded-lg border border-[#8c705c] bg-[#efe1ca] py-2.5 text-xs font-bold text-[#3b2824] hover:bg-[#e5d2b5]"
            >
              Garage &amp; Upgrades
            </button>
            <button
              type="button"
              onClick={onContinue}
              className="flex-1 cursor-pointer rounded-lg border-2 border-[#3c2924] bg-[#f4be55] py-2.5 text-xs font-extrabold text-[#241618] hover:bg-[#ffcf6e]"
            >
              Next Corridor Run
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
