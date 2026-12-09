import { AlertTriangle, MapPin, Megaphone } from 'lucide-react';
import type { ActiveDynamicEvent } from '../game/types';
import { formatNepali, type NepaliScript } from '../game/utils/nepaliText';

interface EventBannerProps {
  event: ActiveDynamicEvent;
  script?: NepaliScript;
  onResolve: (choice: 'primary' | 'secondary') => void;
}

export function EventBanner({
  event,
  script = 'roman',
  onResolve,
}: EventBannerProps) {
  const pct = Math.max(
    0,
    Math.min(100, Math.round((event.timeRemaining / Math.max(1, event.maxDuration)) * 100))
  );
  const isUrgent = Boolean(event.urgent);
  const isRivalRace = event.kind === 'rival_microbus_race';
  const isTrafficCheck = event.kind === 'traffic_police_check';
  const shoutTarget = event.shoutTarget ?? 0;
  const shoutCount = event.shoutCount ?? 0;

  return (
    <div
      className={`pointer-events-auto absolute top-14 left-1/2 z-30 w-[92%] max-w-[27.5rem] -translate-x-1/2 rounded-xl border-2 p-3 text-[#f7ecd7] shadow-[0_8px_20px_rgba(12,7,8,0.62)] sm:top-16 ${
        isUrgent
          ? 'border-[#e85d52] bg-[#2e1416]/96'
          : 'border-[#d6aa5c] bg-[#241819]/95'
      }`}
      role="region"
      aria-label="Kathmandu route event"
      data-testid="dynamic-event-banner"
    >
      <div className="flex items-start justify-between gap-2">
        <div
          className={`flex items-center gap-1.5 text-xs font-extrabold ${
            isUrgent ? 'text-[#ff857a]' : 'text-[#f5ca69]'
          }`}
        >
          {isRivalRace ? (
            <Megaphone className="h-3.5 w-3.5 shrink-0" />
          ) : isUrgent ? (
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          ) : (
            <MapPin className="h-3.5 w-3.5 shrink-0" />
          )}
          <span>{formatNepali(event.titleNepali, script)}</span>
          {isUrgent && (
            <span className="rounded bg-[#e85d52]/25 px-1.5 py-0.5 text-[0.6rem] font-black tracking-wider text-[#ffb4ad] uppercase">
              URGENT
            </span>
          )}
        </div>
        <span
          className={`font-mono-num shrink-0 text-[0.72rem] font-extrabold ${
            isUrgent ? 'text-[#ff9c94]' : 'text-[#cbb79e]'
          }`}
        >
          {Math.ceil(event.timeRemaining)}s
        </span>
      </div>

      <p className="mt-1 text-xs leading-snug text-[#eee0c9]">
        {formatNepali(event.summary, script)}
      </p>

      {shoutTarget > 0 && (
        <div className="mt-2 flex items-center gap-1.5">
          {Array.from({ length: shoutTarget }).map((_, idx) => (
            <div
              key={idx}
              className={`h-2 flex-1 rounded-full ${
                idx < shoutCount ? 'bg-[#8cd994]' : 'bg-[#543235]'
              }`}
            />
          ))}
          <span className="font-mono-num text-[0.65rem] font-bold text-[#f5ca69]">
            {shoutCount}/{shoutTarget} (Press C)
          </span>
        </div>
      )}

      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#4a3632]">
        <div
          className={`h-full transition-all duration-100 ${
            isUrgent ? 'bg-[#e85d52]' : 'bg-[#f4be55]'
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>

      <div className="mt-2.5 flex flex-wrap gap-2">
        <button
          type="button"
          data-testid="event-choice-primary"
          onClick={() => onResolve('primary')}
          className={`min-h-[36px] flex-1 cursor-pointer rounded-lg border-2 px-3 py-1.5 text-xs font-extrabold ${
            isUrgent
              ? 'border-[#5e1d19] bg-[#e85d52] text-[#fff6f5] hover:bg-[#f27066]'
              : 'border-[#3c2924] bg-[#f4be55] text-[#231618] hover:bg-[#ffcf6e]'
          }`}
        >
          {event.actionLabel}
          {isTrafficCheck ? ' [Space]' : isRivalRace ? ' [C]' : ''}
        </button>
        {event.secondaryActionLabel && (
          <button
            type="button"
            data-testid="event-choice-secondary"
            onClick={() => onResolve('secondary')}
            className="min-h-[36px] flex-1 cursor-pointer rounded-lg border border-[#73574b] bg-[#3b292b] px-3 py-1.5 text-xs font-bold text-[#f3e3ca] hover:bg-[#4e383a]"
          >
            {event.secondaryActionLabel}
          </button>
        )}
      </div>
    </div>
  );
}
