import { CheckCircle2, IdCard, ShieldAlert, X } from 'lucide-react';
import { CURRENT_BS_YEAR } from '../game/systems/studentCardSystem';
import type { Passenger } from '../game/types';
import { formatNepali, type NepaliScript } from '../game/utils/nepaliText';

interface StudentCardModalProps {
  passenger: Passenger;
  script?: NepaliScript;
  onResolve: (
    passengerId: string,
    decision: 'accept_discount' | 'reject_full'
  ) => void;
  onClose: () => void;
}

export function StudentCardModal({
  passenger,
  script = 'roman',
  onResolve,
  onClose,
}: StudentCardModalProps) {
  const card = passenger.studentCard;
  if (!card) return null;

  const isPhotocopy = card.issueReason === 'photocopy';
  const rs = script === 'roman' ? 'Rs.' : 'रू';

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-3 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="Inspect Nepali student ID card"
      data-testid="student-card-modal"
    >
      <div className="w-full max-w-[23.5rem] rounded-2xl border-2 border-[#d6aa5c] bg-[#241819] p-3.5 text-[#f7ecd7] shadow-[0_14px_34px_rgba(0,0,0,0.72)]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#f5ca69]">
            <IdCard className="h-4 w-4 shrink-0" />
            <span>
              {script === 'roman'
                ? 'Student ID Check'
                : 'विद्यार्थी कार्ड जाँच · Student ID'}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close student ID inspection"
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-[#5e443a] bg-[#342325] text-[#dfd0ba] hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Laminated Nepali Campus ID Card */}
        <div
          className={`mt-2.5 rounded-xl border-2 p-3 ${
            isPhotocopy
              ? 'border-dashed border-[#8a867e] bg-[#e2ded5]/90 text-[#3f3c37]'
              : 'border-[#2d4f73] bg-[#f7f2e5] text-[#1e2631]'
          }`}
        >
          <div
            className={`flex items-center justify-between border-b pb-1.5 ${
              isPhotocopy ? 'border-[#9e9990]' : 'border-[#c5bda8]'
            }`}
          >
            <div>
              <div className="text-[0.65rem] font-extrabold tracking-wider uppercase opacity-75">
                Student Identity Card
              </div>
              <div className="text-xs leading-tight font-black">
                {card.collegeName}
              </div>
            </div>
            <div
              className={`rounded border px-1.5 py-0.5 text-[0.6rem] font-extrabold uppercase ${
                isPhotocopy
                  ? 'border-[#7c786e] bg-[#cfc9be] text-[#534f48]'
                  : 'border-[#2d4f73] bg-[#dfeaf5] text-[#1f4369]'
              }`}
            >
              45% Off
            </div>
          </div>

          <div className="mt-2.5 grid grid-cols-2 gap-x-2 gap-y-1.5 text-xs">
            <div>
              <div className="text-[0.62rem] font-semibold uppercase opacity-65">
                Student Name
              </div>
              <div className="font-extrabold">
                {formatNepali(card.studentName, script)}
              </div>
            </div>
            <div>
              <div className="text-[0.62rem] font-semibold uppercase opacity-65">
                Valid Until
              </div>
              <div className="font-mono-num font-black">
                {card.validUntilBS} B.S.
              </div>
            </div>
          </div>

          <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-black/10 pt-1.5">
            <span
              className={`rounded px-2 py-0.5 text-[0.62rem] font-extrabold tracking-wide uppercase ${
                isPhotocopy
                  ? 'bg-[#c9c3b8] text-[#5d5950] italic'
                  : 'bg-[#e6dec9] text-[#3c3428]'
              }`}
            >
              {card.stampText}
            </span>
            <span className="font-mono-num text-[0.65rem] font-bold opacity-75">
              Full: {rs} {card.fullFare} → {rs} {card.discountFare}
            </span>
          </div>
        </div>

        <p className="mt-2 text-center text-[0.68rem] text-[#cbb79e]">
          Year: <strong className="text-[#f5ca69]">{CURRENT_BS_YEAR} B.S.</strong>
        </p>

        <div className="mt-2.5 grid grid-cols-2 gap-2">
          <button
            type="button"
            data-testid="student-card-accept"
            onClick={() => onResolve(passenger.id, 'accept_discount')}
            className="flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border-2 border-[#2a5436] bg-[#3f8753] px-2.5 py-2 text-xs font-extrabold text-[#fff8ea] hover:bg-[#4c9c62]"
          >
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            <span>
              Accept ({rs} {card.discountFare})
            </span>
          </button>

          <button
            type="button"
            data-testid="student-card-reject"
            onClick={() => onResolve(passenger.id, 'reject_full')}
            className="flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border-2 border-[#6e2d29] bg-[#b5453c] px-2.5 py-2 text-xs font-extrabold text-[#fff8ea] hover:bg-[#cc5248]"
          >
            <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
            <span>
              Fake! ({rs} {card.fullFare})
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
