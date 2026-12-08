import { Sparkles } from 'lucide-react';
import type { ActiveDynamicEvent } from '../game/types';

interface EventBannerProps {
  event: ActiveDynamicEvent;
  onResolve: (choice: 'primary' | 'secondary') => void;
}

export function EventBanner({ event, onResolve }: EventBannerProps) {
  const pct = Math.max(
    0,
    Math.min(100, Math.round((event.timeRemaining / Math.max(1, event.maxDuration)) * 100))
  );

  return (
    <div
      className="pointer-events-auto absolute top-14 left-1/2 z-30 w-[92%] max-w-[27.5rem] -translate-x-1/2 rounded-xl border-2 border-[#d6aa5c] bg-[#241819]/95 p-3 text-[#f7ecd7] shadow-[0_8px_20px_rgba(12,7,8,0.58)] sm:top-16"
      role="region"
      aria-label="Kathmandu route event"
      data-testid="dynamic-event-banner"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#f5ca69]">
          <Sparkles className="h-3.5 w-3.5 shrink-0" />
          <span>{event.titleNepali}</span>
        </div>
        <span className="font-mono-num shrink-0 text-[0.7rem] font-bold text-[#cbb79e]">
          {Math.ceil(event.timeRemaining)}s
        </span>
      </div>

      <p className="mt-1 text-xs leading-snug text-[#eee0c9]">{event.summary}</p>

      <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-[#4a3632]">
        <div
          className="h-full bg-[#f4be55]"
          style={{ width: `${pct}%` }}
        />
      </div>

      <div className="mt-2.5 flex flex-wrap gap-2">
        <button
          type="button"
          data-testid="event-choice-primary"
          onClick={() => onResolve('primary')}
          className="min-h-[36px] flex-1 cursor-pointer rounded-lg border-2 border-[#3c2924] bg-[#f4be55] px-3 py-1.5 text-xs font-extrabold text-[#231618] hover:bg-[#ffcf6e]"
        >
          {event.actionLabel}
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
