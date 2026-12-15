import { useMemo } from 'react';
import { Award, Cat, ClipboardList, MessageSquare, Settings, Trophy } from 'lucide-react';
import { NEPALI_MONTHS } from '../game/data/routes';
import { getCareerStageDef } from '../game/systems/careerSystem';
import type { SavedCareer } from '../game/systems/save';
import { formatNepali, type NepaliScript } from '../game/utils/nepaliText';
import { loadStreak, previewStreak, STREAK_REWARDS } from '../game/systems/streak';

interface TitleScreenProps {
  saved: SavedCareer | null;
  nepaliScript: NepaliScript;
  onToggleScript: (script: NepaliScript) => void;
  onStartNew: () => void;
  onContinue: () => void;
  onOpenCareer: () => void;
  onOpenLeaderboard: () => void;
  onOpenObjectives: () => void;
  onOpenSettings: () => void;
  onOpenChat: () => void;
}

export function TitleScreen({
  saved,
  nepaliScript,
  onToggleScript,
  onStartNew,
  onContinue,
  onOpenCareer,
  onOpenLeaderboard,
  onOpenObjectives,
  onOpenSettings,
  onOpenChat,
}: TitleScreenProps) {
  const monthLabel = saved
    ? NEPALI_MONTHS[(saved.month - 1) % NEPALI_MONTHS.length]
    : NEPALI_MONTHS[0];
  const rawStage = saved?.career?.stage
    ? getCareerStageDef(saved.career.stage).nepaliTitle
    : 'नयाँ खलासी';
  const stageLabel = formatNepali(rawStage, nepaliScript);
  const streak = useMemo(() => previewStreak(loadStreak()), []);
  const shownStreak = streak.claimable ? streak.nextStreak : streak.activeStreak;
  const filledPips = streak.claimable
    ? streak.cycleIndex
    : streak.cycleIndex + 1;

  return (
    <div
      className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between p-3 sm:p-6"
      aria-label="Title screen"
    >
      <div className="warm-scroll pointer-events-auto max-h-full max-w-[23rem] overflow-y-auto rounded-xl border-2 border-[#3c2924] bg-[#24191b]/94 p-4 text-[#f6ead4] shadow-[0_8px_0_rgba(16,10,12,0.7)] sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <div className="text-[0.68rem] font-semibold tracking-[0.12em] text-[#f2be5c] uppercase">
            {formatNepali('कलंकी · बल्खु · टेकु · रत्नपार्क · कोटेश्वर', nepaliScript)}
          </div>
          <div className="flex shrink-0 overflow-hidden rounded border border-[#5c4239] bg-[#1a1214] text-[0.62rem] font-extrabold">
            <button
              type="button"
              onClick={() => onToggleScript('roman')}
              className={`cursor-pointer px-1.5 py-0.5 ${
                nepaliScript === 'roman'
                  ? 'bg-[#f4be55] text-[#231618]'
                  : 'text-[#cbb79e] hover:text-white'
              }`}
            >
              Roman
            </button>
            <button
              type="button"
              onClick={() => onToggleScript('devanagari')}
              className={`cursor-pointer px-1.5 py-0.5 ${
                nepaliScript === 'devanagari'
                  ? 'bg-[#f4be55] text-[#231618]'
                  : 'text-[#cbb79e] hover:text-white'
              }`}
            >
              नेपाली
            </button>
          </div>
        </div>

        <h1 className="font-pixel mt-1 text-3xl leading-none text-[#fff5e2] sm:text-4xl">
          KHALASI
        </h1>

        <p className="mt-1.5 text-xs text-[#dfd0ba]">
          Collect fares. Handle the rush. Rule the ring road.
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          {saved ? (
            <>
              <button
                type="button"
                data-start="true"
                onClick={onContinue}
                className="min-h-[42px] cursor-pointer rounded-lg border-2 border-[#3c2924] bg-[#f4be55] px-4 py-2 text-sm font-extrabold text-[#231618] hover:bg-[#ffcf6e]"
              >
                Continue ({stageLabel})
              </button>
              <button
                type="button"
                onClick={onStartNew}
                className="min-h-[42px] cursor-pointer rounded-lg border border-[#6e5248] bg-[#362628] px-3.5 py-2 text-xs font-bold text-[#f3e3ca] hover:bg-[#473335]"
              >
                New Game
              </button>
            </>
          ) : (
            <button
              type="button"
              data-start="true"
              onClick={onStartNew}
              className="min-h-[42px] cursor-pointer rounded-lg border-2 border-[#3c2924] bg-[#f4be55] px-5 py-2 text-sm font-extrabold text-[#231618] hover:bg-[#ffcf6e]"
            >
              Start Route
            </button>
          )}
        </div>


        <div
          data-testid="streak-card"
          className="mt-3 rounded-lg border border-[#5c4239] bg-[#2d2022] p-2.5"
        >
          <div className="flex items-center justify-between text-[0.68rem] font-extrabold">
            <span className="text-[#f5ca69]">
              {shownStreak > 0 ? `🔥 ${shownStreak}-day streak` : '🔥 Start a daily streak'}
            </span>
            <span className="text-[#cbb79e]">
              {streak.claimable
                ? `Today: +Rs. ${streak.reward}`
                : 'Come back tomorrow'}
            </span>
          </div>
          <div className="mt-2 grid grid-cols-7 gap-1" aria-hidden>
            {STREAK_REWARDS.map((r, i) => {
              const done = i < filledPips;
              const today = streak.claimable && i === streak.cycleIndex;
              return (
                <div
                  key={i}
                  className={`rounded px-0.5 py-1 text-center text-[0.58rem] font-extrabold leading-none ${
                    done
                      ? 'bg-[#f4be55] text-[#231618]'
                      : today
                        ? 'border border-[#f4be55] bg-[#3a2a22] text-[#f5ca69]'
                        : 'bg-[#1f1517] text-[#8f7a68]'
                  }`}
                >
                  <div>{i === 6 ? '★' : `D${i + 1}`}</div>
                  <div className="mt-0.5 opacity-90">{r}</div>
                </div>
              );
            })}
          </div>
          {streak.claimable && (
            <div className="mt-1.5 text-[0.62rem] text-[#cbb79e]">
              Paid into your cash bag when you start the route.
            </div>
          )}
        </div>

        <div className="mt-3 grid grid-cols-2 gap-1.5 border-t border-[#4a3632] pt-3">
          <button
            type="button"
            onClick={onOpenCareer}
            className="flex cursor-pointer items-center justify-center gap-1.5 rounded-md border border-[#5c4239] bg-[#302123] px-2.5 py-1.5 text-[11px] font-bold text-[#f5e7cf] hover:border-[#f4be55]"
          >
            <Award className="h-3.5 w-3.5 text-[#f4be55]" />
            <span>Career / Garage</span>
          </button>
          <button
            type="button"
            onClick={onOpenLeaderboard}
            className="flex cursor-pointer items-center justify-center gap-1.5 rounded-md border border-[#5c4239] bg-[#302123] px-2.5 py-1.5 text-[11px] font-bold text-[#f5e7cf] hover:border-[#f4be55]"
          >
            <Trophy className="h-3.5 w-3.5 text-[#f4be55]" />
            <span>Leaderboards</span>
          </button>
          <button
            type="button"
            onClick={onOpenObjectives}
            className="flex cursor-pointer items-center justify-center gap-1.5 rounded-md border border-[#5c4239] bg-[#302123] px-2.5 py-1.5 text-[11px] font-bold text-[#f5e7cf] hover:border-[#f4be55]"
          >
            <ClipboardList className="h-3.5 w-3.5 text-[#f4be55]" />
            <span>Objectives</span>
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            className="flex cursor-pointer items-center justify-center gap-1.5 rounded-md border border-[#5c4239] bg-[#302123] px-2.5 py-1.5 text-[11px] font-bold text-[#f5e7cf] hover:border-[#f4be55]"
          >
            <Settings className="h-3.5 w-3.5 text-[#f4be55]" />
            <span>Settings</span>
          </button>
          <div className="col-span-2 grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={onOpenChat}
            className="flex cursor-pointer items-center justify-center gap-1.5 rounded-md border border-[#5c4239] bg-[#2a1d1f] px-2.5 py-1.5 text-[0.7rem] font-bold text-[#f5e7cf] hover:border-[#f4be55] hover:bg-[#362527]"
          >
            <MessageSquare className="h-3.5 w-3.5 text-[#f4be55]" />
            <span>Chat</span>
          </button>
          <a
            href="https://discord.gg/CwxjycqEXP"
            target="_blank"
            rel="noopener noreferrer"
            className="flex cursor-pointer items-center justify-center gap-1.5 rounded-md border border-[#5865F2]/60 bg-[#272b45] px-2.5 py-1.5 text-[0.7rem] font-bold text-[#e6e9ff] hover:border-[#7289da] hover:bg-[#32385a]"
          >
            <span>Discord</span>
          </a>
          <a
            href="https://www.app.reffero.com/skyyy"
            target="_blank"
            rel="noopener noreferrer"
            className="flex cursor-pointer items-center justify-center gap-1.5 rounded-md border border-[#5c4239] bg-[#2a1d1f] px-2.5 py-1.5 text-[0.7rem] font-bold text-[#f5ca69] hover:border-[#f4be55] hover:bg-[#362527]"
          >
            <Cat className="h-3.5 w-3.5 text-[#f4be55]" />
            <span>Chiya</span>
          </a>
          </div>
        </div>

        {saved && (
          <div className="font-mono-num mt-2.5 text-[11px] text-[#cbb79e]">
            Rs. {saved.cash.toLocaleString()} · {monthLabel} Year {saved.year}
          </div>
        )}
      </div>
    </div>
  );
}
