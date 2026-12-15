import { useEffect, useRef } from 'react';
import type { GameState } from '../game/types';

interface ShoutRingProps {
  state: GameState;
  className?: string;
}

/** True when there is a street worth shouting at (stop, or approaching one). */
export function isShoutScene(state: GameState): boolean {
  return (
    state.career.role !== 'driver' &&
    (state.atStop || state.segmentProgress > 0.8) &&
    state.curbCommuters.some((c) => c.intent === 'waiting_for_route')
  );
}

/**
 * A ring that breathes in and out around the shout button. Tap when it touches
 * the button for a Perfect. Drives its own animation frame so it stays smooth
 * regardless of how often the React HUD re-renders.
 */
export function ShoutRing({ state, className = '' }: ShoutRingProps) {
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const el = ref.current;
      if (el) {
        const active = isShoutScene(state) && state.callCooldown < 0.35;
        const d = Math.min(state.shoutBeat, 1 - state.shoutBeat); // 0 on downbeat .. .5
        const scale = 1 + 1.7 * d;
        const hot = d < 0.09;
        el.style.opacity = active ? String(hot ? 1 : 0.85 - d) : '0';
        el.style.transform = `scale(${scale.toFixed(3)})`;
        el.style.borderColor = hot ? '#7ee08f' : '#f4be55';
        el.style.boxShadow = hot ? '0 0 14px #7ee08f' : 'none';
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [state]);

  return (
    <div
      ref={ref}
      aria-hidden
      className={`pointer-events-none absolute inset-0 rounded-xl border-[3px] opacity-0 ${className}`}
    />
  );
}

const LABELS = {
  perfect: { text: 'PERFECT!', color: '#7ee08f' },
  good: { text: 'Good', color: '#f5ca69' },
  miss: { text: 'Off beat…', color: '#ff9f96' },
} as const;

export function ShoutResult({ state }: { state: GameState }) {
  const r = state.shoutResult;
  if (!r) return null;
  const l = LABELS[r.kind];
  return (
    <div
      aria-live="polite"
      className="pointer-events-none absolute right-4 bottom-24 z-20 text-right font-pixel text-2xl drop-shadow-[0_2px_0_rgba(0,0,0,0.7)] sm:text-3xl"
      style={{ color: l.color }}
    >
      {l.text}
      {r.kind === 'perfect' && state.shoutCombo > 1 && (
        <span className="ml-2 text-lg text-[#f5ca69]">x{state.shoutCombo}</span>
      )}
    </div>
  );
}
