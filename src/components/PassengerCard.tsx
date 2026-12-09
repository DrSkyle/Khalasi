import { useEffect, useState } from 'react';
import { RotateCcw, X } from 'lucide-react';
import { KATHMANDU_STOPS } from '../game/data/routes';
import type { Passenger } from '../game/types';
import { formatNepali, type NepaliScript } from '../game/utils/nepaliText';

interface PassengerCardProps {
  passenger: Passenger;
  script?: NepaliScript;
  onHandBackChange: (passengerId: string, changeGiven: number) => void;
  onResolveDispute: (passengerId: string, action: 'apologize' | 'bluff') => void;
  onResolveUnderpayment: (
    passengerId: string,
    action: 'request_balance' | 'forgive'
  ) => void;
  onGuide: (passengerId: string) => void;
  onMoveSeat: (passengerId: string) => void;
  onClose: () => void;
}

const RUPEE_NOTES: Array<{ value: number; bg: string; border: string; text: string }> = [
  { value: 5, bg: 'bg-[#f2d6d3]', border: 'border-[#9c4c48]', text: 'text-[#5c1e1b]' },
  { value: 10, bg: 'bg-[#ebd9c2]', border: 'border-[#8a5d3b]', text: 'text-[#4d2f18]' },
  { value: 20, bg: 'bg-[#f7dfc0]', border: 'border-[#b86a2a]', text: 'text-[#5e310c]' },
  { value: 50, bg: 'bg-[#d4e3eb]', border: 'border-[#3d6c82]', text: 'text-[#183847]' },
  { value: 100, bg: 'bg-[#d4e8d6]', border: 'border-[#3d7348]', text: 'text-[#184021]' },
];

export function PassengerCard({
  passenger,
  script = 'roman',
  onHandBackChange,
  onResolveDispute,
  onResolveUnderpayment,
  onGuide,
  onMoveSeat,
  onClose,
}: PassengerCardProps) {
  const [changeGiven, setChangeGiven] = useState(0);

  useEffect(() => {
    setChangeGiven(0);
  }, [passenger.id]);

  const isRoman = script === 'roman';
  const np = (text: string) => formatNepali(text, script);
  const rs = isRoman ? 'Rs.' : 'रू';
  const dest = KATHMANDU_STOPS[passenger.destinationStopIndex];
  const destLabel = isRoman ? dest.name : dest.nepaliName;
  const paxName = np(passenger.name);
  const roleLabel = np(passenger.roleLabel);

  const isUnderpaid =
    !passenger.farePaid &&
    passenger.fareReady &&
    passenger.tenderedNote < passenger.trueFare;
  const underpayShortage = Math.max(0, passenger.trueFare - passenger.tenderedNote);
  const trueChange = Math.max(0, passenger.tenderedNote - passenger.trueFare);
  const shortage = trueChange - changeGiven; // >0 = short-changing, <0 = kind discount

  const addNote = (val: number) => {
    setChangeGiven((prev) => Math.min(passenger.tenderedNote, prev + val));
  };

  return (
    <aside
      aria-label={`Bhada Pouch — ${paxName}`}
      data-testid="cash-pouch"
      className="pointer-events-auto fixed right-3 bottom-3 z-30 max-h-[80vh] w-[min(20rem,calc(100vw-1.5rem))] overflow-y-auto rounded-xl border-2 border-[#3c2924] bg-[#f7ecda]/98 p-3.5 text-[#261a1b] shadow-[0_8px_0_rgba(20,12,13,0.6)] sm:right-4 sm:bottom-4 sm:w-80 sm:p-4"
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-sm font-extrabold text-[#241618]">{paxName}</div>
          <div className="text-xs text-[#694d42]">
            {roleLabel} ·{' '}
            {passenger.knowsDestination
              ? `${destLabel} (${Math.max(1, passenger.stopsRemaining)} ${isRoman ? 'stops' : 'स्टप'})`
              : isRoman
                ? 'Confused stop'
                : 'स्टप अलमलमा'}
            {passenger.isStudent ? (isRoman ? ' · Student' : ' · विद्यार्थी') : ''}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-[#694d42] hover:bg-[#e8d7bd] hover:text-[#241618]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-2.5 space-y-2 border-t border-[#d9c4a5] pt-2.5">
        {!passenger.knowsDestination && (
          <button
            type="button"
            onClick={() => onGuide(passenger.id)}
            className="w-full cursor-pointer rounded-lg border border-[#3c6f80] bg-[#e1f1f5] px-3 py-1.5 text-left text-xs font-bold text-[#193b47] hover:bg-[#cfe7ee]"
          >
            {isRoman
              ? `Guide: "${destLabel} pugepachhi ma bhandinchhu."`
              : `बाटो बताउनुस्: “${dest.nepaliName} पुगेपछि म भनिदिन्छु।”`}
          </button>
        )}

        {(passenger.sittingWrongSeat || passenger.needsSeatHelp) && (
          <button
            type="button"
            onClick={() => onMoveSeat(passenger.id)}
            className="w-full cursor-pointer rounded-lg border border-[#b07d38] bg-[#f7e7c6] px-3 py-1.5 text-left text-xs font-bold text-[#4a3010] hover:bg-[#f0dab0]"
          >
            {passenger.needsSeatHelp
              ? isRoman
                ? `Find seat for ${paxName}`
                : `${passenger.name} को लागि सिट मिलाइदिनुस्`
              : isRoman
                ? 'Ask to vacate reserved seat'
                : 'आरक्षित सिट खाली गरिदिन अनुरोध गर्नुस्'}
          </button>
        )}

        {/* Fare & Tactile Nepali Cash-Pouch Interaction */}
        {passenger.farePaid ? (
          <div className="text-xs font-semibold text-[#3a6b48]">
            {isRoman
              ? `Bhada paid (${rs} ${passenger.trueFare})`
              : `भाडा मिल्यो (रू ${passenger.trueFare})`}
            {passenger.wantsExit
              ? isRoman
                ? ' · Wants off — slap roof!'
                : ' · ओर्लने बेला भयो — छत ढकढक गर्नुस्!'
              : ''}
          </div>
        ) : passenger.pendingShortage > 0 ? (
          <div className="space-y-2">
            <div className="rounded-lg border border-[#b04b3b] bg-[#f8ddd7] px-3 py-2 text-xs font-bold text-[#6e1f14]">
              {isRoman
                ? `Oi! ${rs} ${passenger.pendingShortage} kam bhayo ni! Thik firta dinus!`
                : `ओए! रू ${passenger.pendingShortage} कम भयो नि! ठिक फिर्ता दिनुस्!`}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onResolveDispute(passenger.id, 'apologize')}
                className="cursor-pointer rounded-lg border-2 border-[#366643] bg-[#d9edd8] px-2.5 py-2 text-xs font-extrabold text-[#1a3d24] hover:bg-[#c8e4c7]"
              >
                {isRoman
                  ? `Sorry · Give ${rs} ${passenger.pendingShortage}`
                  : `माफ गर्नुस् · रू ${passenger.pendingShortage} फिर्ता`}
              </button>
              <button
                type="button"
                onClick={() => onResolveDispute(passenger.id, 'bluff')}
                className="cursor-pointer rounded-lg border-2 border-[#994c38] bg-[#f5ddd5] px-2.5 py-2 text-xs font-extrabold text-[#6b2416] hover:bg-[#edd0c5]"
              >
                {isRoman ? 'Bluff: "Bhada badhyo!"' : 'बहस: “भाडा बढ्यो!”'}
              </button>
            </div>
          </div>
        ) : isUnderpaid ? (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between rounded-lg bg-[#f4dfd6] px-3 py-2 text-xs">
              <span>
                {isRoman ? 'Gave' : 'दिएको'}{' '}
                <strong className="font-mono-num text-[#6e1f14]">
                  {rs} {passenger.tenderedNote}
                </strong>
              </span>
              <span>
                {isRoman ? 'Bhada' : 'भाडा'}{' '}
                <strong className="font-mono-num text-[#241618]">
                  {rs} {passenger.trueFare}
                </strong>
              </span>
              <span className="font-bold text-[#993622]">
                {isRoman ? 'Short' : 'कम'}{' '}
                <strong className="font-mono-num">
                  {rs} {underpayShortage}
                </strong>
              </span>
            </div>
            <div className="text-[11px] font-semibold text-[#6e3a28]">
              {isRoman
                ? 'Bhada kam pugyo — baki magne ki chhodidine?'
                : 'भाडा कम पुग्यो — बाँकी पैसा माग्ने कि छोडिदिने?'}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() =>
                  onResolveUnderpayment(passenger.id, 'request_balance')
                }
                className="cursor-pointer rounded-lg border-2 border-[#366643] bg-[#d9edd8] px-2.5 py-2 text-xs font-extrabold text-[#1a3d24] hover:bg-[#c8e4c7]"
              >
                {isRoman
                  ? `Ask ${rs} ${underpayShortage} baki`
                  : `बाँकी रू ${underpayShortage} माग्नुस्`}
              </button>
              <button
                type="button"
                onClick={() => onResolveUnderpayment(passenger.id, 'forgive')}
                className="cursor-pointer rounded-lg border-2 border-[#3b7080] bg-[#d9edf2] px-2.5 py-2 text-xs font-extrabold text-[#173c47] hover:bg-[#c8e4eb]"
              >
                {isRoman ? 'Thikai chha, chhodinus' : 'ठिकै छ, छोडिदिनुस्'}
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between rounded-lg bg-[#ecdec6] px-3 py-2 text-xs">
              <span>
                {isRoman ? 'Gave' : 'दिएको'}{' '}
                <strong className="font-mono-num text-[#241618]">
                  {rs} {passenger.tenderedNote}
                </strong>
              </span>
              <span>
                {isRoman ? 'Bhada' : 'भाडा'}{' '}
                <strong className="font-mono-num text-[#241618]">
                  {rs} {passenger.trueFare}
                </strong>
              </span>
              <span className="text-[#594136]">
                {isRoman ? 'Firta' : 'फिर्ता'}{' '}
                <strong className="font-mono-num text-[#241618]">
                  {rs} {trueChange}
                </strong>
              </span>
            </div>

            {/* Tactile Nepali Rupee Pouch Stacker */}
            <div>
              <div className="mb-1.5 flex items-center justify-between text-[11px] font-bold text-[#5e4438]">
                <span>{isRoman ? 'Count change' : 'थैलीबाट फिर्ता गन्नुस्'}</span>
                <div className="flex items-center gap-1.5">
                  {trueChange > 0 && (
                    <button
                      type="button"
                      onClick={() => setChangeGiven(trueChange)}
                      className="cursor-pointer rounded bg-[#e2d3ba] px-1.5 py-0.5 text-[10px] font-bold text-[#33221d] hover:bg-[#d6c2a3]"
                    >
                      {isRoman ? `Exact (${trueChange})` : `ठिक (${trueChange})`}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setChangeGiven(0)}
                    aria-label="Reset"
                    className="flex cursor-pointer items-center gap-0.5 rounded bg-[#e2d3ba] px-1.5 py-0.5 text-[10px] font-bold text-[#33221d] hover:bg-[#d6c2a3]"
                  >
                    <RotateCcw className="h-2.5 w-2.5" />
                    {isRoman ? 'Clear' : 'मेटाउनुस्'}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-5 gap-1.5">
                {RUPEE_NOTES.map((note) => (
                  <button
                    key={note.value}
                    type="button"
                    onClick={() => addNote(note.value)}
                    disabled={changeGiven + note.value > passenger.tenderedNote}
                    className={`font-mono-num cursor-pointer rounded-md border px-1 py-1.5 text-center text-xs font-extrabold transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-40 ${note.bg} ${note.border} ${note.text}`}
                  >
                    +{note.value}
                  </button>
                ))}
              </div>
            </div>

            {/* Live pouch preview & Hand Back commit */}
            <div className="flex items-center justify-between text-[11px] font-bold">
              <span className="font-mono-num text-[#241618]">
                {isRoman ? `In hand: ${rs} ${changeGiven}` : `हातमा: रू ${changeGiven}`}
              </span>
              {shortage === 0 ? (
                <span className="text-[#2b6339]">
                  {isRoman ? 'Thik · Honest' : 'ठिक · इमान्दार'}
                </span>
              ) : shortage > 0 ? (
                <span className="text-[#993622]">
                  {isRoman
                    ? `${rs} ${shortage} short (Risk)`
                    : `रू ${shortage} कम फिर्ता (जोखिम)`}
                </span>
              ) : (
                <span className="text-[#275e6e]">
                  {isRoman
                    ? `${rs} ${Math.abs(shortage)} kind discount`
                    : `रू ${Math.abs(shortage)} मायाको छुट`}
                </span>
              )}
            </div>

            <button
              type="button"
              data-testid="hand-back-change"
              onClick={() => onHandBackChange(passenger.id, changeGiven)}
              className={`w-full cursor-pointer rounded-lg border-2 px-3 py-2 text-center text-xs font-extrabold transition ${
                shortage === 0
                  ? 'border-[#366643] bg-[#d9edd8] text-[#1a3d24] hover:bg-[#c8e4c7]'
                  : shortage > 0
                    ? 'border-[#994c38] bg-[#f5ddd5] text-[#6b2416] hover:bg-[#edd0c5]'
                    : 'border-[#3b7080] bg-[#d9edf2] text-[#173c47] hover:bg-[#c8e4eb]'
              }`}
            >
              {trueChange === 0 && changeGiven === 0
                ? isRoman
                  ? `Take exact bhada (${rs} ${passenger.trueFare})`
                  : `ठिक भाडा लिनुस् (रू ${passenger.trueFare})`
                : isRoman
                  ? `Give ${rs} ${changeGiven} firta`
                  : `रू ${changeGiven} फिर्ता दिनुस्`}
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}
