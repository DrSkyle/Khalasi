import { Cat, ExternalLink, Heart, X } from 'lucide-react';

interface ChiyaModalProps {
  onClose: () => void;
}

export function ChiyaModal({ onClose }: ChiyaModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Chiya with Dev"
    >
      <div className="w-full max-w-[25rem] rounded-2xl border-2 border-[#5c4239] bg-[#24191b] p-5 text-[#f6ead4] shadow-[0_12px_28px_rgba(0,0,0,0.75)]">
        <div className="flex items-center justify-between border-b border-[#47332e] pb-2.5">
          <div className="flex items-center gap-2 text-sm font-extrabold text-[#f4be55]">
            <Cat className="h-4 w-4" />
            <span>Chiya with Dev</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Chiya with Dev"
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-[#cbb79e] hover:bg-[#3a282a] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 flex items-center gap-3 rounded-xl border border-[#4a3632] bg-[#1a1214] p-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#5c4239] bg-[#302123] text-[#f4be55]">
            <Cat className="h-6 w-6" />
          </div>
          <p className="text-xs leading-relaxed text-[#dfd0ba]">
            Enjoying the ride? You can buy the dev a cup of chiya (and cat
            treats) to keep the Kathmandu microbus rolling.
          </p>
        </div>

        <div className="mt-3.5 space-y-2 rounded-xl border border-[#4a3632] bg-[#2c1f21] p-3.5 text-xs text-[#e8d9c3]">
          <div className="text-[0.7rem] font-extrabold tracking-wider text-[#f4be55] uppercase">
            What you get &amp; what it helps with
          </div>
          <ul className="space-y-1.5 text-xs leading-snug text-[#dfd0ba]">
            <li className="flex items-start gap-2">
              <Heart className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#e07a5f]" />
              <span>
                Covers server, database &amp; new Kathmandu routes, stops, and
                gameplay updates.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <Cat className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#f4be55]" />
              <span>
                Leave your name or a message — supporters get a shoutout &amp;
                help vote on what comes next (plus, the dev really loves cats).
              </span>
            </li>
          </ul>
          <p className="pt-1 text-[0.7rem] text-[#b59e87]">
            100% optional — no pay-to-win, the full game is always free.
          </p>
        </div>

        <div className="mt-4 flex items-center gap-2">
          <a
            href="https://www.app.reffero.com/skyyy"
            target="_blank"
            rel="noopener noreferrer"
            onClick={onClose}
            className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#f4be55] px-4 py-2 text-xs font-extrabold text-[#231618] hover:bg-[#ffcf6e]"
          >
            <span>Open Reffero</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg border border-[#6e5248] bg-[#362628] px-3 py-2 text-xs font-bold text-[#f3e3ca] hover:bg-[#473335]"
          >
            Maybe Later
          </button>
        </div>
      </div>
    </div>
  );
}
