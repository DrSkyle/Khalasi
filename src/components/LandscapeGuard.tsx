import { Maximize2, RotateCw } from 'lucide-react';
import { useEffect, useState } from 'react';

export function isViewportPortrait(width: number, height: number): boolean {
  if (!Number.isFinite(width) || !Number.isFinite(height)) return false;
  return height > width;
}

export function useIsPortrait(): boolean {
  const [portrait, setPortrait] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return isViewportPortrait(window.innerWidth, window.innerHeight);
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const update = () => {
      setPortrait(isViewportPortrait(window.innerWidth, window.innerHeight));
    };

    update();

    const mql =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(orientation: portrait)')
        : null;

    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    mql?.addEventListener?.('change', update);

    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
      mql?.removeEventListener?.('change', update);
    };
  }, []);

  return portrait;
}

/**
 * Best-effort fullscreen + Screen Orientation API lock to landscape.
 * Safely no-ops on desktop browsers or iOS Safari where orientation.lock is unsupported.
 */
export async function tryLockLandscape(): Promise<boolean> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return false;
  }

  try {
    const docEl = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };
    if (!document.fullscreenElement) {
      if (typeof docEl.requestFullscreen === 'function') {
        await docEl.requestFullscreen();
      } else if (typeof docEl.webkitRequestFullscreen === 'function') {
        await docEl.webkitRequestFullscreen();
      }
    }
  } catch {
    // Fullscreen request can fail without gesture or on iOS Safari; continue to orientation lock attempt.
  }

  try {
    const orientation = window.screen?.orientation as
      | (ScreenOrientation & { lock?: (mode: string) => Promise<void> })
      | undefined;
    if (orientation && typeof orientation.lock === 'function') {
      await orientation.lock('landscape');
      return true;
    }
  } catch {
    // Unsupported or blocked by browser policy; user can rotate device physically.
  }

  return false;
}

interface LandscapeGuardProps {
  isPortrait: boolean;
}

export function LandscapeGuard({ isPortrait }: LandscapeGuardProps) {
  const [lockAttempted, setLockAttempted] = useState(false);

  useEffect(() => {
    if (!isPortrait) {
      setLockAttempted(false);
    }
  }, [isPortrait]);

  if (!isPortrait) return null;

  const handleLockClick = async () => {
    const locked = await tryLockLandscape();
    if (!locked) {
      setLockAttempted(true);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#1a1214] p-6 text-center text-[#f6ead4] select-none"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="landscape-guard-title"
      aria-describedby="landscape-guard-desc"
      data-testid="landscape-guard"
    >
      <div className="w-full max-w-sm rounded-2xl border-2 border-[#5c4239] bg-[#24191b] px-6 py-7 shadow-[0_10px_0_rgba(12,7,9,0.75)]">
        {/* Animated Phone-to-Landscape Illustration */}
        <div className="mx-auto mb-5 flex h-24 w-24 items-center justify-center rounded-2xl border border-[#4a3632] bg-[#1a1214]">
          <div className="khalasi-rotate-device relative flex h-14 w-9 items-center justify-center rounded-lg border-2 border-[#f4be55] bg-[#2e2022] shadow-[0_0_16px_rgba(244,190,85,0.2)]">
            <div className="h-8 w-5 rounded-sm bg-[#3f2c2f]" />
            <div className="absolute bottom-1 h-1 w-2.5 rounded-full bg-[#f4be55]" />
          </div>
        </div>

        <div className="inline-flex items-center gap-1.5 rounded-full border border-[#5c4239] bg-[#302123] px-3 py-1 text-[11px] font-bold tracking-wider text-[#f4be55] uppercase">
          <RotateCw className="h-3.5 w-3.5" />
          <span>तेर्सो मोड आवश्यक · Landscape Only</span>
        </div>

        <h1
          id="landscape-guard-title"
          className="font-pixel mt-3 text-2xl leading-tight text-[#fff5e2]"
        >
          Rotate to Landscape
        </h1>

        <p
          id="landscape-guard-desc"
          className="mt-2.5 text-xs leading-relaxed text-[#dfd0ba]"
        >
          <strong className="text-[#fff5e2]">Microbus Khalasi</strong> can only
          be played in horizontal landscape mode. Turn your device sideways or
          widen your window to board the microbus.
        </p>

        <button
          type="button"
          onClick={() => void handleLockClick()}
          className="mt-5 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border-2 border-[#3c2924] bg-[#f4be55] px-4 py-2.5 text-xs font-extrabold text-[#231618] hover:bg-[#ffcf6e]"
        >
          <Maximize2 className="h-4 w-4" />
          <span>Fullscreen &amp; Lock Landscape</span>
        </button>

        {lockAttempted && (
          <p className="mt-2.5 text-[11px] text-[#cbb79e]">
            Auto-rotation lock isn&apos;t supported by this browser — simply
            rotate your device sideways (and unlock rotation in system settings).
          </p>
        )}
      </div>
    </div>
  );
}
