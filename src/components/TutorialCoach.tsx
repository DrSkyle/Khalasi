import { useEffect, useRef, useState } from 'react';
import type { GameState } from '../game/types';

interface TutorialCoachProps {
  state: GameState;
  isTouch: boolean;
  onFinish: () => void;
}

interface Step {
  title: string;
  body: string;
  touchBody?: string;
  done: (s: GameState, base: Baseline) => boolean;
  manual?: boolean;
}

interface Baseline {
  x: number;
  fares: number;
}

const STEPS: Step[] = [
  {
    title: 'Welcome, Khalasi! You work the door and the cash bag.',
    body: 'Walk along the aisle with A / D (or the arrow keys).',
    touchBody: 'Walk the aisle with the on-screen arrows, or tap a spot on the floor.',
    done: (s, b) => Math.abs(s.khalasiX - b.x) > 25,
  },
  {
    title: 'Collect a fare',
    body: 'When a passenger holds out cash, walk beside them and press E to take the fare and give back change.',
    touchBody: 'When a passenger holds out cash, tap them to take the fare and give back change.',
    done: (s, b) => s.totalFaresCollected > b.fares,
  },
  {
    title: 'Tell the driver to go',
    body: 'Press Space to shout "Thak-Thak!" and the microbus rolls to the next stop.',
    touchBody: 'Tap the Thak-Thak (Go) button to roll to the next stop.',
    done: (s) => !s.atStop || s.busSpeed > 0.15,
  },
  {
    title: 'You are a Khalasi now',
    body: 'At a stop, watch the curb: people with a raised hand and a gold arrow want a ride. Tap them to wave them in before their patience runs out. Give Mahila and Briddha seats to the right people, and keep your voice up with Chiya (T).',
    manual: true,
    done: () => false,
  },
];

/**
 * Light, skippable first-run guide. Each step advances on its own when the
 * player does the thing, so it never blocks and never needs a separate mode.
 */
export function TutorialCoach({ state, isTouch, onFinish }: TutorialCoachProps) {
  const [step, setStep] = useState(0);
  const base = useRef<Baseline>({ x: state.khalasiX, fares: state.totalFaresCollected });
  const advanceTimer = useRef<number | null>(null);
  const [justDone, setJustDone] = useState(false);

  const current = STEPS[step];

  useEffect(() => {
    if (current.manual || justDone) return;
    if (current.done(state, base.current)) {
      setJustDone(true);
      advanceTimer.current = window.setTimeout(() => {
        base.current = { x: state.khalasiX, fares: state.totalFaresCollected };
        setJustDone(false);
        setStep((n) => n + 1);
      }, 900);
    }
  });

  useEffect(
    () => () => {
      if (advanceTimer.current) window.clearTimeout(advanceTimer.current);
    },
    []
  );

  if (state.dynamicEvents.active || state.paused) return null;

  const isLast = step === STEPS.length - 1;

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="tutorial-coach"
      className="pointer-events-auto absolute bottom-20 left-1/2 z-20 w-[min(26rem,92vw)] -translate-x-1/2 rounded-xl border-2 border-[#f4be55] bg-[#241819]/96 p-3.5 text-[#f6ead4] shadow-[0_10px_26px_rgba(0,0,0,0.6)]"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1" aria-hidden>
          {STEPS.map((_, i) => (
            <span
              key={i}
              className={`h-1.5 w-6 rounded-full ${
                i < step || (i === step && justDone)
                  ? 'bg-[#6fbf7f]'
                  : i === step
                    ? 'bg-[#f4be55]'
                    : 'bg-[#4a3632]'
              }`}
            />
          ))}
        </div>
        {!isLast && (
          <button
            type="button"
            onClick={onFinish}
            className="cursor-pointer text-[0.65rem] font-bold text-[#cbb79e] underline hover:text-white"
          >
            Skip tutorial
          </button>
        )}
      </div>
      <div className="mt-2 text-sm font-extrabold text-[#f5ca69]">
        {justDone ? '✓ Nice!' : current.title}
      </div>
      {!justDone && (
        <p className="mt-1 text-xs leading-snug text-[#dfd0ba]">
          {isTouch && current.touchBody ? current.touchBody : current.body}
        </p>
      )}
      {isLast && (
        <button
          type="button"
          onClick={onFinish}
          className="mt-3 w-full cursor-pointer rounded-lg border-2 border-[#3c2924] bg-[#f4be55] px-3 py-1.5 text-xs font-extrabold text-[#231618] hover:bg-[#ffcf6e]"
        >
          Start earning
        </button>
      )}
    </div>
  );
}
