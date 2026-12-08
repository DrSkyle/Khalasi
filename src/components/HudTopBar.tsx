import {
  Award,
  ClipboardList,
  Cloud,
  CloudRain,
  Megaphone,
  MessageSquare,
  Pause,
  Radio,
  Sun,
  Trophy,
} from 'lucide-react';
import { KATHMANDU_STOPS } from '../game/data/routes';
import { getCareerStageDef } from '../game/systems/careerSystem';
import type { GameState, TimeOfDay } from '../game/types';

interface HudTopBarProps {
  state: GameState;
  radioOpen: boolean;
  radioPlaying: boolean;
  adCooldownSec: number;
  onToggleRadio: () => void;
  onOpenAd: () => void;
  onOpenChat: () => void;
  onOpenCareer: () => void;
  onOpenLeaderboard: () => void;
  onOpenObjectives: () => void;
  onPause: () => void;
}

const TIME_OF_DAY_NE: Record<TimeOfDay, string> = {
  early_morning: 'बिहानीपख',
  morning: 'बिहान',
  morning_rush: 'बिहानको भीड',
  midday: 'मध्यान्ह',
  afternoon: 'दिउँसो',
  evening: 'साँझ',
  sunset: 'साँझ',
  night: 'रात',
};

export function HudTopBar({
  state,
  radioOpen,
  radioPlaying,
  adCooldownSec,
  onToggleRadio,
  onOpenAd,
  onOpenChat,
  onOpenCareer,
  onOpenLeaderboard,
  onOpenObjectives,
  onPause,
}: HudTopBarProps) {
  const currentStop = KATHMANDU_STOPS[state.currentStopIndex];
  const nextStop = KATHMANDU_STOPS[state.nextStopIndex];
  const stageDef = getCareerStageDef(state.career.stage);
  const progressPct = state.atStop
    ? state.isMidRouteStop
      ? Math.round(state.segmentProgress * 100)
      : 100
    : Math.max(2, Math.min(100, Math.round(state.segmentProgress * 100)));

  const hasClaimableObj =
    state.dailyObjectives.some((o) => !o.claimed && o.progress >= o.target) ||
    state.weeklyChallenges.some((o) => !o.claimed && o.progress >= o.target);

  return (
    <header
      className="pointer-events-none absolute top-0 right-0 left-0 z-20 flex items-center justify-between gap-2 px-2.5 py-2 sm:px-4 sm:py-2.5"
      aria-label="Game status bar"
    >
      {/* Top-left: Balance + Career Rank / Role */}
      <div
        className="pointer-events-auto flex shrink-0 items-baseline gap-2 rounded-lg border border-[#523b34]/75 bg-[#241819]/88 px-2.5 py-1.5 text-[#f6ead4] sm:px-3"
        data-testid="hud-cash"
      >
        <span className="font-mono-num whitespace-nowrap text-sm font-extrabold text-[#f5ca69] sm:text-base">
          रू {state.cash.toLocaleString()}
        </span>
        <span
          className="hidden whitespace-nowrap text-[0.7rem] font-semibold text-[#dfd0ba] md:inline"
          aria-label="Career rank"
        >
          {state.career.role === 'driver' ? 'चालक मोड' : stageDef.nepaliTitle}
        </span>
      </div>

      {/* Top-centre: Current Kathmandu stop, direction, weather & time phase */}
      <div className="pointer-events-none flex min-w-0 max-w-[20rem] flex-1 flex-col items-center gap-1 rounded-lg border border-[#523b34]/65 bg-[#241819]/84 px-2.5 py-1.5 text-[#f6ead4] sm:min-w-[12rem] sm:px-3">
        <div className="flex w-full items-center justify-between gap-1.5 text-[0.7rem] font-semibold sm:text-xs">
          <span className="truncate">
            {state.atStop && state.isMidRouteStop
              ? 'बाटोमा रोकियो'
              : currentStop.nepaliName}
          </span>
          <span className="shrink-0 text-[#f2c46d]">
            → {nextStop.nepaliName}
          </span>
          <span className="hidden shrink-0 items-center gap-1 text-[0.65rem] text-[#cbb79e] sm:inline-flex">
            {state.weather === 'rain' ? (
              <CloudRain className="h-3 w-3 text-[#8bc2e8]" />
            ) : state.weather === 'cloudy' ? (
              <Cloud className="h-3 w-3 text-[#cbd6de]" />
            ) : (
              <Sun className="h-3 w-3 text-[#f5ca69]" />
            )}
            <span>{TIME_OF_DAY_NE[state.timeOfDay]}</span>
          </span>
        </div>
        <div className="h-1 w-full overflow-hidden rounded-full bg-[#4a3632]">
          <div
            className="h-full bg-[#e6a657]"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Top-right: Compact icon controls (Sponsor Ad, Radio, Objectives, Leaderboard, Career/Garage, Pause) */}
      <div className="pointer-events-auto flex items-center gap-1 sm:gap-1.5">
        <button
          type="button"
          onClick={onOpenAd}
          disabled={adCooldownSec > 0}
          aria-label="Watch in-bus sponsor ad"
          title={
            adCooldownSec > 0
              ? `Sponsor ad ready in ${adCooldownSec}s`
              : 'Watch In-Bus Sponsor Ad (+रू 60)'
          }
          className={`relative flex h-8 items-center gap-1 rounded-lg border px-2 text-[0.65rem] font-extrabold sm:h-9 ${
            adCooldownSec > 0
              ? 'cursor-not-allowed border-[#4a3632] bg-[#241819]/70 text-[#8d7969]'
              : 'cursor-pointer border-[#5c4239] bg-[#241819]/90 text-[#f5ca69] hover:border-[#f4be55]'
          }`}
        >
          <Megaphone className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">
            {adCooldownSec > 0 ? `${adCooldownSec}s` : '+रू60'}
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenChat}
          aria-label="Open community chat"
          title="Community Chat & Discord"
          className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#5c4239] bg-[#241819]/90 text-[#f5e7cf] hover:border-[#f4be55] hover:text-[#f5ca69] sm:h-9 sm:w-9"
        >
          <MessageSquare className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={onToggleRadio}
          aria-label="Open bus radio"
          title="माइक्रोबस रेडियो"
          className={`flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border sm:h-9 sm:w-9 ${
            radioOpen || radioPlaying
              ? 'border-[#f4be55] bg-[#3b2926] text-[#f5ca69]'
              : 'border-[#5c4239] bg-[#241819]/90 text-[#f5e7cf] hover:border-[#f4be55]'
          }`}
        >
          <Radio className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={onOpenObjectives}
          aria-label="Open objectives and achievements"
          title="दैनिक लक्ष्य र उपलब्धि (O)"
          data-testid="hud-objectives-btn"
          className="relative flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#5c4239] bg-[#241819]/90 text-[#f5e7cf] hover:border-[#f4be55] hover:text-[#f5ca69] sm:h-9 sm:w-9"
        >
          <ClipboardList className="h-4 w-4" />
          {hasClaimableObj && (
            <span className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-[#f4be55]" />
          )}
        </button>

        <button
          type="button"
          onClick={onOpenLeaderboard}
          aria-label="Open leaderboards"
          title="वरीयता सूची (L)"
          data-testid="hud-leaderboard-btn"
          className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#5c4239] bg-[#241819]/90 text-[#f5e7cf] hover:border-[#f4be55] hover:text-[#f5ca69] sm:h-9 sm:w-9"
        >
          <Trophy className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={onOpenCareer}
          aria-label="Open career and garage"
          title="करियर र ग्यारेज (G)"
          data-testid="hud-career-btn"
          className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#5c4239] bg-[#241819]/90 text-[#f5e7cf] hover:border-[#f4be55] hover:text-[#f5ca69] sm:h-9 sm:w-9"
        >
          <Award className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={onPause}
          aria-label="Pause and settings"
          title="रोक्नुस् / सेटिङ (Esc)"
          className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#5c4239] bg-[#241819]/90 text-[#f5e7cf] hover:border-[#f4be55] sm:h-9 sm:w-9"
        >
          <Pause className="h-4 w-4" />
        </button>
      </div>
    </header>
  );
}
