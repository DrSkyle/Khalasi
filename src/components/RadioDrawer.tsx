import { useRef } from 'react';
import { Music, Pause, Play, Plus, SkipForward, Trash2, X } from 'lucide-react';

export interface CustomTrack {
  id: string;
  name: string;
  url: string;
}

interface RadioDrawerProps {
  fmActive: boolean;
  tracks: CustomTrack[];
  activeTrackIndex: number;
  customPlaying: boolean;
  volume: number;
  onToggleFm: () => void;
  onAddSongs: (files: FileList) => void;
  onPlayTrack: (index: number) => void;
  onToggleCustomPlay: () => void;
  onNextTrack: () => void;
  onRemoveTrack: (id: string) => void;
  onVolumeChange: (v: number) => void;
  onClose: () => void;
}

export function RadioDrawer({
  fmActive,
  tracks,
  activeTrackIndex,
  customPlaying,
  volume,
  onToggleFm,
  onAddSongs,
  onPlayTrack,
  onToggleCustomPlay,
  onNextTrack,
  onRemoveTrack,
  onVolumeChange,
  onClose,
}: RadioDrawerProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const currentTrack = tracks[activeTrackIndex] ?? null;

  return (
    <aside
      aria-label="Bus radio player"
      className="pointer-events-auto absolute top-14 right-4 z-30 w-80 rounded-xl border-2 border-[#5c4239] bg-[#24191b]/96 p-4 text-[#f5e7cf] shadow-[0_10px_24px_rgba(0,0,0,0.65)]"
    >
      <div className="flex items-center justify-between border-b border-[#47332e] pb-2.5">
        <div className="flex items-center gap-2 text-sm font-bold text-[#f5ca69]">
          <Music className="h-4 w-4" />
          <span>Microbus Stereo</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close bus radio"
          className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-[#cbb79e] hover:bg-[#3a282a] hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Built-in Kathmandu FM */}
      <div className="mt-3 flex items-center justify-between rounded-lg bg-[#302224] px-3 py-2.5">
        <div>
          <div className="text-xs font-bold text-[#fff3dd]">
            Kathmandu FM 98.4
          </div>
          <div className="text-[11px] text-[#bfa993]">
            Soft Nepali folk ambient loop
          </div>
        </div>
        <button
          type="button"
          onClick={onToggleFm}
          className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-bold ${
            fmActive
              ? 'bg-[#f4be55] text-[#241618]'
              : 'bg-[#453234] text-[#f5e7cf] hover:bg-[#574042]'
          }`}
        >
          {fmActive ? 'On' : 'Play FM'}
        </button>
      </div>

      {/* Custom User Songs Playlist */}
      <div className="mt-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-[#e6d3ba]">
            Your Bus Playlist ({tracks.length})
          </span>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex cursor-pointer items-center gap-1 rounded-md bg-[#453234] px-2.5 py-1 text-xs font-bold text-[#f5ca69] hover:bg-[#594143]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Songs</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                onAddSongs(e.target.files);
                e.target.value = '';
              }
            }}
          />
        </div>

        {currentTrack ? (
          <div className="mt-2 rounded-lg bg-[#302224] p-2.5">
            <div className="truncate text-xs font-bold text-[#fff3dd]">
              {currentTrack.name}
            </div>
            <div className="mt-2 flex items-center gap-2">
              <button
                type="button"
                onClick={onToggleCustomPlay}
                aria-label={customPlaying ? 'Pause song' : 'Play song'}
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-md bg-[#f4be55] text-[#241618]"
              >
                {customPlaying ? (
                  <Pause className="h-4 w-4" />
                ) : (
                  <Play className="h-4 w-4" />
                )}
              </button>
              <button
                type="button"
                onClick={onNextTrack}
                aria-label="Next song"
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-md bg-[#453234] text-[#f5e7cf] hover:bg-[#574042]"
              >
                <SkipForward className="h-4 w-4" />
              </button>
            </div>
          </div>
        ) : (
          <p className="mt-2 text-xs text-[#b59e87]">
            Add local MP3, WAV, or OGG songs to play on the microbus speakers.
          </p>
        )}

        {tracks.length > 0 && (
          <ul className="warm-scroll mt-2 max-h-28 space-y-1 overflow-y-auto">
            {tracks.map((tr, idx) => (
              <li
                key={tr.id}
                className={`flex items-center justify-between gap-2 rounded px-2 py-1 text-xs ${
                  idx === activeTrackIndex && customPlaying
                    ? 'bg-[#4a3531] text-[#f5ca69]'
                    : 'text-[#dfd0ba] hover:bg-[#332426]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onPlayTrack(idx)}
                  className="flex-1 cursor-pointer truncate text-left"
                >
                  {tr.name}
                </button>
                <button
                  type="button"
                  onClick={() => onRemoveTrack(tr.id)}
                  aria-label={`Remove ${tr.name}`}
                  className="cursor-pointer text-[#a88e79] hover:text-[#e8746b]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Radio Volume */}
      <label className="mt-3 flex items-center justify-between gap-3 border-t border-[#47332e] pt-3 text-xs text-[#cbb79e]">
        <span>Stereo Volume</span>
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={volume}
          onChange={(e) => onVolumeChange(Number(e.target.value))}
          className="w-32 accent-[#f4be55]"
        />
      </label>
    </aside>
  );
}
