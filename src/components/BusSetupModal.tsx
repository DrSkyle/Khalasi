import { Bus, Lock, X } from 'lucide-react';
import { useState } from 'react';
import { checkBusPlateAvailable } from '../game/systems/leaderboardService';
import { getOrCreateAnonPlayerId } from '../game/systems/save';

interface BusSetupModalProps {
  defaultDisplayName: string;
  onConfirm: (opts: {
    displayName: string;
    plateNumber: string;
    busName: string;
  }) => void;
  onClose: () => void;
}

const PLATE_PREFIX = 'बा २ ख';

export function BusSetupModal({
  defaultDisplayName,
  onConfirm,
  onClose,
}: BusSetupModalProps) {
  const initialName =
    defaultDisplayName && defaultDisplayName !== 'Kathmandu Rider'
      ? defaultDisplayName
      : '';
  const [displayName, setDisplayName] = useState(initialName);
  const [plateDigits, setPlateDigits] = useState('');
  const [busName, setBusName] = useState('');
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cleanDigits = plateDigits.replace(/\D/g, '').slice(0, 4);
  const cleanBusName = busName.trim();
  const cleanDisplayName = displayName.trim();
  const isValid =
    cleanDigits.length === 4 &&
    cleanBusName.length >= 2 &&
    cleanDisplayName.length >= 2;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValid || checking) return;
    setChecking(true);
    setError(null);
    const verdict = await checkBusPlateAvailable(
      cleanDigits,
      getOrCreateAnonPlayerId()
    );
    setChecking(false);
    if (!verdict.available) {
      setError(
        verdict.reason ??
          `Bus plate ${PLATE_PREFIX} ${cleanDigits} is already taken.`
      );
      return;
    }
    onConfirm({
      displayName: cleanDisplayName,
      plateNumber: cleanDigits,
      busName: cleanBusName,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Name your microbus"
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="w-full max-w-[26rem] rounded-2xl border-2 border-[#5c4239] bg-[#24191b] p-5 text-[#f6ead4] shadow-[0_12px_28px_rgba(0,0,0,0.75)]"
      >
        <div className="flex items-center justify-between border-b border-[#47332e] pb-2.5">
          <div className="flex items-center gap-2 text-sm font-extrabold text-[#f4be55]">
            <Bus className="h-4 w-4" />
            <span>Register Your Microbus</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cancel"
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-[#cbb79e] hover:bg-[#3a282a] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 flex items-start gap-1.5 text-xs leading-relaxed text-[#dfd0ba]">
          <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#f4be55]" />
          <span>
            Pick your unique 4-digit bus plate, bus name, and your name.{' '}
            <strong className="text-[#fff5e2]">
              Locked permanently once started
            </strong>{' '}
            — used for leaderboard rankings and prize claims.
          </span>
        </p>

        {/* Bus Number Plate (Fixed prefix + 4 digits) */}
        <div className="mt-3.5">
          <label className="block text-[0.7rem] font-extrabold tracking-wider text-[#f4be55] uppercase">
            Bus Number (4 digits)
          </label>
          <div className="mt-1.5 flex items-center gap-2">
            <div className="rounded-lg border-2 border-[#5c4239] bg-[#9e352c] px-3 py-2 text-sm font-extrabold text-[#fff5e2]">
              {PLATE_PREFIX}
            </div>
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]{4}"
              maxLength={4}
              value={cleanDigits}
              onChange={(e) =>
                setPlateDigits(e.target.value.replace(/\D/g, '').slice(0, 4))
              }
              placeholder="4821"
              aria-label="4-digit bus number"
              className="font-mono-num w-28 rounded-lg border-2 border-[#5c4239] bg-[#1a1214] px-3 py-2 text-center text-base font-extrabold tracking-widest text-[#fff5e2] focus:border-[#f4be55] focus:outline-none"
            />
            <span className="text-[0.7rem] text-[#b59e87]">
              {cleanDigits.length}/4 digits
            </span>
          </div>
        </div>

        {/* Bus Name */}
        <div className="mt-3">
          <label className="block text-[0.7rem] font-extrabold tracking-wider text-[#f4be55] uppercase">
            Bus Name
          </label>
          <input
            type="text"
            maxLength={24}
            value={busName}
            onChange={(e) => setBusName(e.target.value)}
            placeholder="e.g. हिमाल यातायात or Sajha Express"
            aria-label="Bus name"
            className="mt-1.5 w-full rounded-lg border border-[#5c4239] bg-[#1a1214] px-3 py-2 text-xs font-bold text-[#fff5e2] placeholder-[#8d7969] focus:border-[#f4be55] focus:outline-none"
          />
        </div>

        {/* Conductor / Player Name */}
        <div className="mt-3">
          <label className="block text-[0.7rem] font-extrabold tracking-wider text-[#f4be55] uppercase">
            Your Name (Required)
          </label>
          <input
            type="text"
            maxLength={20}
            required
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="Enter your name"
            aria-label="Your name"
            className="mt-1.5 w-full rounded-lg border border-[#5c4239] bg-[#1a1214] px-3 py-2 text-xs font-bold text-[#fff5e2] placeholder-[#8d7969] focus:border-[#f4be55] focus:outline-none"
          />
        </div>

        {/* Live Plate Preview */}
        <div className="mt-3.5 rounded-lg border border-[#4a3632] bg-[#1a1214] px-3 py-2 text-center text-xs font-bold text-[#f5ca69]">
          {PLATE_PREFIX} {cleanDigits || '____'} · {cleanBusName || 'Your Bus Name'}
        </div>

        {error && (
          <div className="mt-2.5 rounded-md border border-[#8f3830] bg-[#3a1f1d] px-3 py-1.5 text-xs font-semibold text-[#f5b4ad]">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={!isValid || checking}
          className="mt-4 w-full cursor-pointer rounded-lg bg-[#f4be55] px-4 py-2.5 text-xs font-extrabold text-[#231618] hover:bg-[#ffcf6e] disabled:cursor-not-allowed disabled:bg-[#3d2d2a] disabled:text-[#8d7969]"
        >
          {checking
            ? 'Checking plate availability...'
            : isValid
              ? 'Lock Plate & Start Route'
              : 'Enter your name, 4-digit number & bus name'}
        </button>
      </form>
    </div>
  );
}
