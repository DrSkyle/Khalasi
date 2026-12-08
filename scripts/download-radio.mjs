#!/usr/bin/env node
/**
 * Download a YouTube playlist (or single video) into public/radio/ as compact MP3s
 * and regenerate public/radio/playlist.json for the in-game Microbus Stereo.
 *
 * Usage:
 *   npm run radio:download -- "https://www.youtube.com/playlist?list=..."
 *   npm run radio:download -- --replace "https://www.youtube.com/playlist?list=..."
 *   npm run radio:sync
 */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');
const radioDir = path.join(projectRoot, 'public', 'radio');
const manifestPath = path.join(radioDir, 'playlist.json');
const AUDIO_EXTS = new Set(['.mp3', '.m4a', '.ogg', '.wav', '.aac', '.opus']);

function formatTrackName(filename) {
  const stem = filename.replace(/\.[^/.]+$/, '');
  const withoutIndex = stem.replace(/^\d+[-_\s]+/, '');
  return (withoutIndex || stem).replace(/[_]+/g, ' ').trim();
}

function syncManifest() {
  fs.mkdirSync(radioDir, { recursive: true });
  const files = fs
    .readdirSync(radioDir)
    .filter((f) => AUDIO_EXTS.has(path.extname(f).toLowerCase()))
    .sort((a, b) => a.localeCompare(b));

  const tracks = files.map((file, idx) => ({
    id: `radio_${idx + 1}_${file.replace(/[^a-zA-Z0-9]/g, '_').slice(0, 32)}`,
    name: formatTrackName(file),
    url: `/radio/${encodeURIComponent(file)}`,
  }));

  fs.writeFileSync(manifestPath, JSON.stringify({ tracks }, null, 2) + '\n', 'utf8');
  console.log(`Synced ${tracks.length} track(s) to public/radio/playlist.json`);
}

const args = process.argv.slice(2);
const syncOnly = args.includes('--sync-only');
const replace = args.includes('--replace');
const urls = args.filter((a) => !a.startsWith('--'));

if (syncOnly) {
  syncManifest();
  process.exit(0);
}

if (urls.length === 0) {
  console.error('Usage: npm run radio:download -- [--replace] "<YOUTUBE_PLAYLIST_OR_VIDEO_URL>"');
  process.exit(1);
}

fs.mkdirSync(radioDir, { recursive: true });

if (replace) {
  for (const file of fs.readdirSync(radioDir)) {
    if (AUDIO_EXTS.has(path.extname(file).toLowerCase())) {
      fs.unlinkSync(path.join(radioDir, file));
    }
  }
}

const envPath = `/opt/homebrew/bin:/usr/local/bin:${process.env.PATH ?? ''}`;

for (const url of urls) {
  console.log(`Downloading playlist/audio from: ${url}`);
  const result = spawnSync(
    'yt-dlp',
    [
      '--yes-playlist',
      '--ignore-errors',
      '--no-overwrites',
      '--extract-audio',
      '--audio-format',
      'mp3',
      '--audio-quality',
      '128K',
      '--restrict-filenames',
      '-o',
      path.join(radioDir, '%(playlist_index|00)s-%(title).80s.%(ext)s'),
      url,
    ],
    {
      stdio: 'inherit',
      env: { ...process.env, PATH: envPath },
    }
  );

  if (result.error) {
    console.error('Failed to run yt-dlp:', result.error.message);
    process.exit(1);
  }
}

syncManifest();
