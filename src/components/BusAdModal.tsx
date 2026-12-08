import { Megaphone, X } from 'lucide-react';
import { useEffect, useState } from 'react';

export const BUS_AD_REWARD_RS = 60;
const AD_DURATION_SEC = 5;

const BUS_SPONSORS = [
  {
    brand: 'Himalayan Instant Noodles',
    tagline: 'तातो झोल, यात्रा गोल! Best snack between Kalanki and Koteshwor.',
    badge: 'SPONSORED · FOOD',
    accent: '#d95b3b',
  },
  {
    brand: 'Everest 4G Super Pack',
    tagline: 'Rs. 25 मा दिनभरि डाटा — Stream Microbus Stereo anywhere in the Valley.',
    badge: 'SPONSORED · TELECOM',
    accent: '#2f6f7e',
  },
  {
    brand: 'Gorkha Masala Chiya',
    tagline: 'अदुवा र अलैंचीको स्वाद — Available at Ratnapark & Balkhu tea stalls.',
    badge: 'SPONSORED · BEVERAGE',
    accent: '#d69c36',
  },
  {
    brand: 'Teku Tyre & Auto Works',
    tagline: 'पञ्चर टाल्ने देखि इन्जिन ट्युनिङ — 10% off for regular microbus drivers.',
    badge: 'SPONSORED · GARAGE',
    accent: '#5b7a53',
  },
] as const;

interface BusAdModalProps {
  onClaim: (reward: number) => void;
  onClose: () => void;
}

export function BusAdModal({ onClaim, onClose }: BusAdModalProps) {
  const [secondsLeft, setSecondsLeft] = useState(AD_DURATION_SEC);
  const [sponsor] = useState(
    () => BUS_SPONSORS[Math.floor(Math.random() * BUS_SPONSORS.length)]
  );

  useEffect(() => {
    const win = window as Window & {
      KHALASI_SHOW_REWARDED_AD?: () => Promise<boolean>;
      adBreak?: (config: {
        type: string;
        name: string;
        beforeReward?: (showAdFn: () => void) => void;
        adViewed?: () => void;
        adBreakDone?: (info: { breakStatus?: string }) => void;
      }) => void;
    };

    if (typeof win.KHALASI_SHOW_REWARDED_AD === 'function') {
      let cancelled = false;
      void win.KHALASI_SHOW_REWARDED_AD().then((ok) => {
        if (!cancelled && ok) setSecondsLeft(0);
      });
      return () => {
        cancelled = true;
      };
    }

    // Try Google AdSense H5 Games rewarded ad if ready; fallback timer keeps working while pending review
    if (typeof win.adBreak === 'function') {
      try {
        win.adBreak({
          type: 'reward',
          name: 'khalasi_bus_sponsor',
          beforeReward(showAdFn) {
            showAdFn();
          },
          adViewed() {
            setSecondsLeft(0);
          },
        });
      } catch {
        // Fallback to simulated sponsor timer
      }
    }

    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const progressPct = Math.round(
    ((AD_DURATION_SEC - secondsLeft) / AD_DURATION_SEC) * 100
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="In-bus sponsor ad"
    >
      <div className="w-full max-w-[24rem] rounded-2xl border-2 border-[#5c4239] bg-[#24191b] p-5 text-[#f6ead4] shadow-[0_12px_28px_rgba(0,0,0,0.7)]">
        <div className="flex items-center justify-between border-b border-[#47332e] pb-2.5">
          <div className="flex items-center gap-2 text-xs font-extrabold tracking-wider text-[#f4be55] uppercase">
            <Megaphone className="h-4 w-4" />
            <span>In-Bus Sponsor Spot</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Skip sponsor ad"
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-[#cbb79e] hover:bg-[#3a282a] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div
          className="mt-4 rounded-xl border border-[#5c4239] bg-[#1a1214] p-4"
          style={{ borderLeftWidth: '5px', borderLeftColor: sponsor.accent }}
        >
          <span
            className="inline-block rounded px-2 py-0.5 text-[0.65rem] font-extrabold text-white"
            style={{ backgroundColor: sponsor.accent }}
          >
            {sponsor.badge}
          </span>
          <h2 className="font-pixel mt-2 text-xl text-[#fff5e2]">
            {sponsor.brand}
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-[#dfd0ba]">
            {sponsor.tagline}
          </p>
        </div>

        <div className="mt-4">
          <div className="flex items-center justify-between text-[0.7rem] font-semibold text-[#cbb79e]">
            <span>
              {secondsLeft > 0
                ? `Sponsor reward in ${secondsLeft}s...`
                : 'Reward ready!'}
            </span>
            <span className="font-mono-num text-[#f4be55]">
              +रू {BUS_AD_REWARD_RS}
            </span>
          </div>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#4a3632]">
            <div
              className="h-full bg-[#f4be55] transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        <div className="mt-4 flex items-center gap-2">
          <button
            type="button"
            disabled={secondsLeft > 0}
            onClick={() => onClaim(BUS_AD_REWARD_RS)}
            className={`flex-1 rounded-lg px-4 py-2 text-xs font-extrabold ${
              secondsLeft > 0
                ? 'cursor-not-allowed bg-[#3d2d2a] text-[#8d7969]'
                : 'cursor-pointer bg-[#f4be55] text-[#231618] hover:bg-[#ffcf6e]'
            }`}
          >
            {secondsLeft > 0
              ? `Please wait (${secondsLeft}s)`
              : `Claim +रू ${BUS_AD_REWARD_RS}`}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg border border-[#6e5248] bg-[#362628] px-3 py-2 text-xs font-bold text-[#f3e3ca] hover:bg-[#473335]"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
