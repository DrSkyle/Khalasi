import { Award, CheckCircle2, ClipboardList, Trophy, X } from 'lucide-react';
import { useState } from 'react';
import { ACHIEVEMENT_DEFS } from '../game/systems/objectivesSystem';
import type { GameState, ObjectiveProgress } from '../game/types';

interface ObjectivesModalProps {
  state: GameState;
  onClaimObjective: (objectiveId: string) => void;
  onClose: () => void;
}

export function ObjectivesModal({
  state,
  onClaimObjective,
  onClose,
}: ObjectivesModalProps) {
  const [tab, setTab] = useState<'objectives' | 'achievements'>('objectives');
  const unlockedSet = new Set(state.achievements);

  const renderObjectiveRow = (obj: ObjectiveProgress) => {
    const pct = Math.min(100, Math.round((obj.progress / Math.max(1, obj.target)) * 100));
    const ready = obj.progress >= obj.target && !obj.claimed;

    return (
      <div
        key={obj.id}
        className="flex flex-col justify-between gap-2 rounded-lg border border-[#c7a983] bg-[#faf2e3] p-3 sm:flex-row sm:items-center"
      >
        <div className="flex-1">
          <div className="flex items-center gap-2 text-xs font-extrabold text-[#241618]">
            <span>{obj.nepaliTitle}</span>
            <span className="font-normal text-[#694635]">· {obj.title}</span>
          </div>
          <div className="mt-1.5 flex items-center gap-2">
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#e3d1b4]">
              <div
                className={`h-full ${obj.claimed ? 'bg-[#2e6b43]' : 'bg-[#d98a36]'}`}
                style={{ width: `${pct}%` }}
              />
            </div>
            <span className="font-mono-num text-[11px] font-bold text-[#4f362c]">
              {obj.progress}/{obj.target}
            </span>
          </div>
          <div className="mt-1 text-[11px] font-semibold text-[#694635]">
            Reward: Rs. {obj.rewardCash} + {obj.rewardXp} XP
          </div>
        </div>

        <div className="shrink-0">
          {obj.claimed ? (
            <span className="inline-flex items-center gap-1 rounded-md bg-[#2e6b43] px-3 py-1.5 text-xs font-bold text-white">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Claimed
            </span>
          ) : ready ? (
            <button
              type="button"
              onClick={() => onClaimObjective(obj.id)}
              className="cursor-pointer rounded-md border-2 border-[#3c2924] bg-[#f4be55] px-3.5 py-1.5 text-xs font-extrabold text-[#241618] hover:bg-[#ffcf6e]"
            >
              Claim Rs. {obj.rewardCash}
            </button>
          ) : (
            <span className="inline-block rounded-md bg-[#e8d9c0] px-3 py-1.5 text-xs font-bold text-[#786557]">
              In Progress
            </span>
          )}
        </div>
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Daily objectives, weekly challenges and achievements"
      data-testid="objectives-modal"
    >
      <div className="ticket-panel flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl">
        <div className="flex items-center justify-between border-b-2 border-[#3c2924] bg-[#2a1d1e] px-5 py-4 text-[#f6ead4]">
          <div>
            <div className="text-xs font-semibold text-[#f4be55]">
              दैनिक लक्ष्य र उपलब्धि · {state.achievements.length}/{ACHIEVEMENT_DEFS.length} Achievements
            </div>
            <h2 className="font-pixel text-2xl text-[#fff5e2]">
              Objectives &amp; Achievements
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close objectives"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-[#6e5248] bg-[#3d2a2c] text-[#f6ead4] hover:bg-[#52393b]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex border-b border-[#c7a983] bg-[#ebd8ba] px-4 pt-2">
          <button
            type="button"
            onClick={() => setTab('objectives')}
            className={`flex cursor-pointer items-center gap-1.5 rounded-t-lg px-4 py-2 text-xs font-extrabold ${
              tab === 'objectives'
                ? 'border-t-2 border-r border-l border-[#3c2924] bg-[#fdf5e6] text-[#241618]'
                : 'text-[#5e4439] hover:text-[#241618]'
            }`}
          >
            <ClipboardList className="h-3.5 w-3.5" />
            <span>Daily &amp; Weekly</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('achievements')}
            className={`flex cursor-pointer items-center gap-1.5 rounded-t-lg px-4 py-2 text-xs font-extrabold ${
              tab === 'achievements'
                ? 'border-t-2 border-r border-l border-[#3c2924] bg-[#fdf5e6] text-[#241618]'
                : 'text-[#5e4439] hover:text-[#241618]'
            }`}
          >
            <Trophy className="h-3.5 w-3.5" />
            <span>Achievements ({state.achievements.length}/{ACHIEVEMENT_DEFS.length})</span>
          </button>
        </div>

        <div className="warm-scroll flex-1 space-y-5 overflow-y-auto p-5">
          {tab === 'objectives' ? (
            <>
              <div>
                <h3 className="mb-2 text-xs font-extrabold tracking-wide text-[#2b1b18] uppercase">
                  Daily Objectives ({state.dailyDateKey})
                </h3>
                <div className="space-y-2">
                  {state.dailyObjectives.map(renderObjectiveRow)}
                </div>
              </div>
              <div>
                <h3 className="mb-2 text-xs font-extrabold tracking-wide text-[#2b1b18] uppercase">
                  Weekly Challenges ({state.weeklyKey})
                </h3>
                <div className="space-y-2">
                  {state.weeklyChallenges.map(renderObjectiveRow)}
                </div>
              </div>
            </>
          ) : (
            <div className="grid gap-2.5 sm:grid-cols-2">
              {ACHIEVEMENT_DEFS.map((ach) => {
                const isUnlocked = unlockedSet.has(ach.id);
                return (
                  <div
                    key={ach.id}
                    className={`rounded-lg border-2 p-3 ${
                      isUnlocked
                        ? 'border-[#3a6b4c] bg-[#e0ebd8]'
                        : 'border-[#c7a983] bg-[#faf2e3] opacity-85'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-extrabold text-[#241618]">
                          {ach.nepaliTitle}
                        </div>
                        <div className="text-[11px] font-bold text-[#5e4439]">
                          {ach.title}
                        </div>
                      </div>
                      <Award
                        className={`h-4 w-4 shrink-0 ${
                          isUnlocked ? 'text-[#2e6b43]' : 'text-[#9a8674]'
                        }`}
                      />
                    </div>
                    <p className="mt-1.5 text-[11px] leading-snug text-[#4f362c]">
                      {ach.description}
                    </p>
                    <div className="mt-2 flex items-center justify-between text-[10px] font-bold">
                      <span className="text-[#694635]">+{ach.rewardXp} XP</span>
                      <span className={isUnlocked ? 'text-[#2e6b43]' : 'text-[#8c7868]'}>
                        {isUnlocked ? 'Unlocked' : 'Locked'}
                      </span>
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
