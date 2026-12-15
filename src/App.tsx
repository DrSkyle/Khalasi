import { useCallback, useEffect, useRef, useState } from 'react';
import { BusAdModal } from './components/BusAdModal';
import { BusSetupModal } from './components/BusSetupModal';
import { CommunityChatModal } from './components/CommunityChatModal';
import {
  CareerGarageModal,
  type CareerGarageTab,
} from './components/CareerGarageModal';
import { DriverControlsBar } from './components/DriverControlsBar';
import { EventBanner } from './components/EventBanner';
import { HudTopBar } from './components/HudTopBar';
import {
  LandscapeGuard,
  tryLockLandscape,
  useIsPortrait,
} from './components/LandscapeGuard';
import { LeaderboardModal } from './components/LeaderboardModal';
import { DriverPromotedModal, PauseModal } from './components/Modals';
import { ObjectivesModal } from './components/ObjectivesModal';
import { PassengerCard } from './components/PassengerCard';
import { RadioDrawer, type CustomTrack } from './components/RadioDrawer';
import { SettlementModal } from './components/SettlementModal';
import { StudentCardModal } from './components/StudentCardModal';
import { TitleScreen } from './components/TitleScreen';
import { MicrobusSoundEngine } from './game/audio/soundEngine';
import { GameManager } from './game/core/GameManager';
import { DRIVER_POS, KHALASI_POS } from './game/data/routes';
import {
  LOGICAL_H,
  LOGICAL_W,
  MicrobusRenderer,
} from './game/renderer/busRenderer';
import { settleCompletedJourney } from './game/systems/economySystem';
import {
  submitJourneySettlement,
  syncPlayerProfile,
} from './game/systems/leaderboardService';
import {
  clearCareer,
  extractCareerSave,
  fetchCloudSave,
  getActiveSessionFlag,
  getOrCreateAnonPlayerId,
  loadCareer,
  saveCareer,
  setActiveSessionFlag,
  syncSaveToCloud,
  writeSavedCareer,
  type SavedCareer,
} from './game/systems/save';
import {
  boardPassenger,
  needsCashPouch,
  needsStudentCardCheck,
  spawnStreetPedestrian,
} from './game/systems/simulation';
import {
  setTrafficCongestion,
  spawnStreetActivity,
  spawnTrafficVehicle,
} from './game/systems/trafficSystem';
import type { GameSettings, JourneySettlement } from './game/types';
import { formatNepali } from './game/utils/nepaliText';
import { TutorialCoach } from './components/TutorialCoach';
import { addNotice } from './game/systems/simulation';
import {
  claimTodayStreak,
  isTutorialDone,
  markTutorialDone,
} from './game/systems/streak';

interface SpeechBubbleItem {
  id: string;
  speaker: string;
  text: string;
  leftPct: number;
  topPct: number;
}

export default function App() {
  const [savedCareer, setSavedCareer] = useState<SavedCareer | null>(() =>
    loadCareer()
  );
  const managerRef = useRef<GameManager | null>(null);
  if (!managerRef.current) {
    managerRef.current = new GameManager({ savedCareer });
  }
  const rendererRef = useRef<MicrobusRenderer>(new MicrobusRenderer());
  const soundRef = useRef<MicrobusSoundEngine>(new MicrobusSoundEngine());
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const keysRef = useRef<{ left: boolean; right: boolean }>({
    left: false,
    right: false,
  });
  const touchDirRef = useRef<-1 | 0 | 1>(0);
  const shownSettlementIdRef = useRef<string | null>(null);

  const [hudVersion, setHudVersion] = useState(0);
  const [careerOpen, setCareerOpen] = useState(false);
  const [careerInitialTab, setCareerInitialTab] = useState<CareerGarageTab>('career');
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const [objectivesOpen, setObjectivesOpen] = useState(false);
  const [titleSettingsOpen, setTitleSettingsOpen] = useState(false);
  const [activeSettlement, setActiveSettlement] = useState<JourneySettlement | null>(null);
  const [settlementSyncStatus, setSettlementSyncStatus] = useState<
    'pending' | 'synced' | 'offline'
  >('pending');
  const [radioOpen, setRadioOpen] = useState(false);
  const [fmActive, setFmActive] = useState(false);
  const [tracks, setTracks] = useState<CustomTrack[]>([]);
  const [activeTrackIndex, setActiveTrackIndex] = useState(0);
  const [customPlaying, setCustomPlaying] = useState(false);
  const [radioPromptOpen, setRadioPromptOpen] = useState(false);
  const radioPromptShownRef = useRef(false);
  const [adOpen, setAdOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [busSetupOpen, setBusSetupOpen] = useState(false);
  const [tutorialActive, setTutorialActive] = useState(false);
  const [adCooldownSec, setAdCooldownSec] = useState(0);
  const [hoverCursor, setHoverCursor] = useState(false);
  const [bubble, setBubble] = useState<SpeechBubbleItem | null>(null);

  const isPortrait = useIsPortrait();

  const anyModalOpen =
    careerOpen ||
    leaderboardOpen ||
    objectivesOpen ||
    titleSettingsOpen ||
    adOpen ||
    chatOpen ||
    busSetupOpen ||
    activeSettlement !== null;

  useEffect(() => {
    if (adCooldownSec <= 0) return;
    const t = window.setInterval(() => {
      setAdCooldownSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(t);
  }, [adCooldownSec > 0]);

  useEffect(() => {
    if (!isPortrait) return;
    keysRef.current.left = false;
    keysRef.current.right = false;
    touchDirRef.current = 0;
    managerRef.current?.setDriverInput({ throttle: false, brake: false });
  }, [isPortrait]);

  const syncHud = useCallback(() => {
    setHudVersion((v) => v + 1);
  }, []);

  const cloudSyncTimerRef = useRef<number | null>(null);

  const persistNow = useCallback(() => {
    const mgr = managerRef.current!;
    saveCareer(mgr.state);
    const snapshot = extractCareerSave(mgr.state);
    setSavedCareer(snapshot);
    if (cloudSyncTimerRef.current !== null) {
      window.clearTimeout(cloudSyncTimerRef.current);
    }
    cloudSyncTimerRef.current = window.setTimeout(() => {
      cloudSyncTimerRef.current = null;
      void syncSaveToCloud(snapshot);
      if (mgr.state.phase === 'PLAYING') {
        void syncPlayerProfile(mgr.state);
      }
    }, 2500);
  }, []);

  const ensureAudio = useCallback(() => {
    soundRef.current.unlock(managerRef.current!.state.settings);
  }, []);

  /** Pays today's streak bonus into the cash bag when a route begins. */
  const applyDailyBonus = useCallback((mgr: GameManager) => {
    const { reward, streak } = claimTodayStreak();
    if (reward <= 0) return;
    mgr.state.cash += reward;
    addNotice(
      mgr.state,
      640,
      300,
      `Day ${streak} streak · +रू ${reward}`,
      '#f5ca69'
    );
    saveCareer(mgr.state);
  }, []);

  const maybeLockTouchLandscape = useCallback(() => {
    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: coarse)').matches
    ) {
      void tryLockLandscape();
    }
  }, []);

  const closeAllOverlays = useCallback(() => {
    setCareerOpen(false);
    setLeaderboardOpen(false);
    setObjectivesOpen(false);
    setTitleSettingsOpen(false);
    setRadioOpen(false);
    setActiveSettlement(null);
  }, []);

  const handleStartNew = useCallback(() => {
    const existingProfile = loadCareer()?.profile ?? managerRef.current?.state.profile;
    const alreadyRegistered =
      existingProfile &&
      existingProfile.displayName &&
      existingProfile.displayName !== 'Kathmandu Rider' &&
      existingProfile.busName &&
      existingProfile.busName !== 'बा २ ख ४८२१ · हिमाल यातायात';

    if (alreadyRegistered) {
      clearCareer();
      setSavedCareer(null);
      shownSettlementIdRef.current = null;
      const mgr = managerRef.current!;
      mgr.startNew(null, true);
      mgr.state.profile.displayName = existingProfile.displayName;
      mgr.state.profile.busName = existingProfile.busName;
      mgr.state.customization.busName = existingProfile.busName;
      applyDailyBonus(mgr);
      setActiveSessionFlag(true);
      ensureAudio();
      maybeLockTouchLandscape();
      saveCareer(mgr.state);
      const snapshot = extractCareerSave(mgr.state);
      setSavedCareer(snapshot);
      void syncSaveToCloud(snapshot);
      void syncPlayerProfile(mgr.state);
      closeAllOverlays();
      syncHud();
      return;
    }

    setBusSetupOpen(true);
  }, [applyDailyBonus, closeAllOverlays, ensureAudio, maybeLockTouchLandscape, syncHud]);

  const handleConfirmBusSetup = useCallback(
    ({
      displayName,
      plateNumber,
      busName,
    }: {
      displayName: string;
      plateNumber: string;
      busName: string;
    }) => {
      clearCareer();
      setSavedCareer(null);
      shownSettlementIdRef.current = null;
      const mgr = managerRef.current!;
      mgr.startNew(null, true);
      const formattedBus = `बा २ ख ${plateNumber} · ${busName}`;
      mgr.state.profile.displayName = displayName;
      mgr.state.profile.busName = formattedBus;
      mgr.state.customization.busName = formattedBus;
      applyDailyBonus(mgr);
      setTutorialActive(!isTutorialDone());
      setActiveSessionFlag(true);
      ensureAudio();
      maybeLockTouchLandscape();
      saveCareer(mgr.state);
      const snapshot = extractCareerSave(mgr.state);
      setSavedCareer(snapshot);
      void syncSaveToCloud(snapshot);
      void syncPlayerProfile(mgr.state);
      setBusSetupOpen(false);
      closeAllOverlays();
      syncHud();
    },
    [applyDailyBonus, closeAllOverlays, ensureAudio, maybeLockTouchLandscape, syncHud]
  );

  const handleContinue = useCallback(() => {
    const loaded = loadCareer();
    const mgr = managerRef.current!;
    mgr.startNew(loaded, true);
    applyDailyBonus(mgr);
    setActiveSessionFlag(true);
    ensureAudio();
    maybeLockTouchLandscape();
    closeAllOverlays();
    syncHud();
  }, [applyDailyBonus, closeAllOverlays, ensureAudio, maybeLockTouchLandscape, syncHud]);

  const presentSettlement = useCallback((settlement: JourneySettlement) => {
    shownSettlementIdRef.current = settlement.journeyId;
    setActiveSettlement(settlement);
    setSettlementSyncStatus('pending');
    const mgr = managerRef.current!;
    void submitJourneySettlement(mgr.state, settlement).then((res) => {
      setSettlementSyncStatus(res.online && res.ok ? 'synced' : 'offline');
    });
  }, []);

  // Strong anonymous session restore & periodic/lifecycle cloud auto-save
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') return;

    const mgr = managerRef.current!;
    const localSave = loadCareer();
    const wasPlaying = getActiveSessionFlag();

    if (localSave && wasPlaying && mgr.state.phase === 'TITLE') {
      mgr.startNew(localSave, true);
      syncHud();
    }

    const anonId = getOrCreateAnonPlayerId();
    let cancelled = false;
    void fetchCloudSave(anonId).then((cloudSave) => {
      if (cancelled || !cloudSave) return;
      const currentLocal = loadCareer();
      if (!currentLocal || cloudSave.savedAt > currentLocal.savedAt) {
        writeSavedCareer(cloudSave);
        setSavedCareer(cloudSave);
        if (wasPlaying && mgr.state.phase === 'TITLE') {
          mgr.startNew(cloudSave, true);
          syncHud();
        }
      }
    });

    const flushSave = (keepalive = false) => {
      if (mgr.state.phase !== 'PLAYING') return;
      saveCareer(mgr.state);
      const snapshot = extractCareerSave(mgr.state);
      setSavedCareer(snapshot);
      void syncSaveToCloud(snapshot, keepalive);
    };

    const intervalId = window.setInterval(() => flushSave(false), 15_000);
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') flushSave(true);
    };
    const onPageHide = () => flushSave(true);

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', onPageHide);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, [syncHud]);

  // Deterministic ?autostart=1&scene=... verification harness
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') !== '1') return;

    const mgr = managerRef.current!;
    mgr.startCurrent(true);
    const scene = params.get('scene');
    const s = mgr.state;

    if (
      scene === 'kalanki' ||
      scene === 'balkhu' ||
      scene === 'teku' ||
      scene === 'ratnapark' ||
      scene === 'koteshwor'
    ) {
      const stopMap = {
        kalanki: 0,
        balkhu: 1,
        teku: 2,
        ratnapark: 3,
        koteshwor: 4,
      } as const;
      s.currentStopIndex = stopMap[scene];
      s.nextStopIndex = (stopMap[scene] + 1) % 5;
      s.atStop = true;
      s.isMidRouteStop = false;
      s.segmentProgress = 0;
      s.worldScroll = stopMap[scene] * 360;
      s.timeOfDay =
        scene === 'kalanki'
          ? 'morning_rush'
          : scene === 'balkhu'
            ? 'midday'
            : scene === 'teku'
              ? 'afternoon'
              : scene === 'ratnapark'
                ? 'evening'
                : 'morning';
      s.weather = scene === 'teku' ? 'cloudy' : 'clear';
      s.driver.speech = null;
      s.driver.speechTimer = 0;
      mgr.step(0.05);
    } else if (scene === 'spatial_traffic' || scene === 'm3b_overtaking') {
      s.curbCommuters = [];
      s.traffic.vehicles = [];
      s.timeOfDay = 'afternoon';
      s.weather = 'clear';
      setTrafficCongestion(s, 'moderate', { holdSeconds: 45, ensureLeadVehicle: false });
      mgr.slapRoof();
      for (let i = 0; i < 65; i++) mgr.step(0.05);
      // Foreground scooter cleanly below bus wheels (same_outer, y=516), opposite taxi (y=416), trailing delivery (same_bus)
      spawnTrafficVehicle(s, {
        type: 'scooter',
        lane: 'same_outer',
        x: 420,
        speed: 1.45,
        variant: 1,
        force: true,
      });
      spawnTrafficVehicle(s, {
        type: 'motorcycle',
        lane: 'same_outer',
        x: 690,
        speed: 1.5,
        variant: 0,
        force: true,
      });
      spawnTrafficVehicle(s, {
        type: 'taxi',
        lane: 'opposite',
        x: 916,
        speed: 0.9,
        variant: 0,
        force: true,
      });
      spawnTrafficVehicle(s, {
        type: 'delivery',
        lane: 'same_bus',
        x: 24,
        speed: 0.72,
        variant: 0,
        force: true,
      });
      s.driver.speech = null;
      s.driver.speechTimer = 0;
      s.khalasiSpeech = null;
      s.khalasiSpeechTimer = 0;
      mgr.step(0.05);
    } else if (scene === 'spatial_boarding_exit') {
      s.currentStopIndex = 3; // Ratnapark
      s.nextStopIndex = 4;
      s.atStop = true;
      s.doorOpen = 1;
      s.curbCommuters = [];
      const waiter = spawnStreetPedestrian(s, {
        archetype: 'office_dai',
        forceIntent: 'waiting_for_route',
        x: 882,
        boardingDelay: 9,
      });
      if (waiter) {
        waiter.waving = true;
        waiter.lookingAtBus = true;
        waiter.y = 398;
      }
      const boarder = spawnStreetPedestrian(s, {
        archetype: 'college_girl',
        forceIntent: 'boarding',
        x: 678,
        boardingDelay: 0,
      });
      if (boarder) {
        boarder.y = 446;
      }
      const exited = spawnStreetPedestrian(s, {
        archetype: 'tarkari_didi',
        forceIntent: 'exited',
        x: 852,
      });
      if (exited) {
        exited.y = 402;
        exited.walkDir = 1;
      }
      const crosser = spawnStreetActivity(s, {
        kind: 'roadside_crosser',
        x: 34,
        variant: 1,
        force: true,
      });
      if (crosser) {
        crosser.y = 432;
        crosser.crossingState = 'crossing_near';
      }
      s.driver.speech = null;
      s.driver.speechTimer = 0;
      mgr.step(0.05);
    } else if (scene === 'rain_night') {
      s.currentStopIndex = 1; // Balkhu
      s.nextStopIndex = 2;
      s.timeOfDay = 'night';
      s.weather = 'rain';
      s.upgrades.exterior = 2;
      mgr.slapRoof();
      for (let i = 0; i < 45; i++) mgr.step(0.05);
      s.driver.speech = null;
      s.driver.speechTimer = 0;
    } else if (scene === 'dynamic_event') {
      s.currentStopIndex = 3;
      s.nextStopIndex = 4;
      mgr.triggerEvent('late_exam_student');
      mgr.step(0.05);
    } else if (scene === 'driver_mode') {
      s.career.driverUnlocked = true;
      mgr.setRole('driver', { forcePractice: true });
      s.doorOpen = 0;
      s.atStop = false;
      s.busSpeed = 0.62;
      s.driver.state = 'CRUISING';
      for (let i = 0; i < 20; i++) mgr.step(0.05);
    } else if (scene === 'garage') {
      s.cash = 4200;
      s.condition.engine = 74;
      s.condition.brakes = 68;
      s.condition.cleanliness = 54;
      setCareerInitialTab('garage');
      setCareerOpen(true);
    } else if (scene === 'career') {
      s.career.xp = 620;
      s.cash = 12500;
      setCareerInitialTab('career');
      setCareerOpen(true);
    } else if (scene === 'settlement') {
      s.journeyLedger.faresEarned = 420;
      s.journeyLedger.passengersServed = 12;
      s.journeyLedger.startedAtMs = Date.now() - 180_000;
      const settled = settleCompletedJourney(s);
      presentSettlement(settled);
    } else if (scene === 'leaderboard') {
      setLeaderboardOpen(true);
    } else if (scene === 'objectives') {
      setObjectivesOpen(true);
    } else if (scene === 'boarding' || scene === 'finding_seat') {
      const waiter = s.curbCommuters.find((c) => c.intent === 'waiting_for_route');
      if (waiter) waiter.boardingDelay = 0.05;
      const initialCount = s.passengers.length;
      const targetX = scene === 'boarding' ? 672 : 475;
      for (let i = 0; i < 160; i++) {
        mgr.step(0.05);
        if (s.passengers.length > initialCount) {
          const newest = s.passengers[s.passengers.length - 1];
          if (newest.x <= targetX) break;
        }
      }
    } else if (scene === 'standing') {
      for (let i = 0; i < 6; i++) {
        const seated = boardPassenger(s, {
          archetype: i % 2 === 0 ? 'college_boy' : 'office_dai',
          pickyAboutCrowd: false,
        });
        if (seated) {
          seated.x = seated.targetX;
          seated.y = seated.targetY;
          seated.state = 'seated';
          seated.lifecycle = 'SEATED';
        }
      }
      const stander = boardPassenger(s, {
        archetype: 'tourist_trekker',
        pickyAboutCrowd: false,
        forceStopsRemaining: 3,
      });
      if (stander) {
        stander.x = stander.targetX;
        stander.y = stander.targetY;
        stander.state = 'standing';
        stander.lifecycle = 'STANDING';
      }
      mgr.slapRoof();
      for (let i = 0; i < 20; i++) mgr.step(0.05);
    } else if (scene === 'm2_pouch') {
      const p = s.passengers[0];
      if (p) {
        p.fareReady = true;
        p.farePaid = false;
        p.trueFare = 35;
        p.tenderedNote = 100;
        s.khalasiX = Math.max(140, Math.min(620, p.x + 28));
        s.khalasiFacing = -1;
        mgr.interactNearest();
      }
    }
    syncHud();
  }, [presentSettlement, syncHud]);

  // Sync body dataset attributes for deterministic QA inspection
  useEffect(() => {
    const s = managerRef.current!.state;
    if (isPortrait) {
      document.body.dataset.state = 'paused';
    } else if (s.phase === 'TITLE') {
      document.body.dataset.state = 'title';
    } else if (s.phase === 'DRIVER_PROMOTED') {
      document.body.dataset.state = 'gameover';
    } else if (s.paused || anyModalOpen) {
      document.body.dataset.state = 'paused';
    } else {
      document.body.dataset.state = 'playing';
    }
    document.body.dataset.orientation = isPortrait ? 'portrait' : 'landscape';
    document.body.dataset.driverState = s.driver.state;
    document.body.dataset.playerRole = s.career.role;
    document.body.dataset.stopIndex = String(s.currentStopIndex);
  }, [hudVersion, anyModalOpen, isPortrait]);

  // Load built-in radio playlist from /radio/playlist.json on startup
  useEffect(() => {
    let cancelled = false;
    fetch('/radio/playlist.json')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { tracks?: CustomTrack[] } | null) => {
        if (cancelled || !data || !Array.isArray(data.tracks) || data.tracks.length === 0) {
          return;
        }
        setTracks((prev) => {
          const existingUrls = new Set(prev.map((t) => t.url));
          const fresh = data.tracks!.filter(
            (t) => t && typeof t.url === 'string' && typeof t.name === 'string' && !existingUrls.has(t.url)
          );
          return fresh.length > 0 ? [...fresh, ...prev] : prev;
        });
      })
      .catch(() => {
        // Ignore if playlist manifest is absent
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Gently offer to turn on the bus radio a few seconds into gameplay instead of startling the player
  const currentPhase = managerRef.current?.state.phase;
  useEffect(() => {
    if (
      currentPhase !== 'PLAYING' ||
      tracks.length === 0 ||
      customPlaying ||
      fmActive ||
      radioPromptShownRef.current ||
      tutorialActive
    ) {
      return;
    }
    const timer = window.setTimeout(() => {
      radioPromptShownRef.current = true;
      setRadioPromptOpen(true);
    }, 45000);
    return () => window.clearTimeout(timer);
  }, [currentPhase, tracks.length, customPlaying, fmActive, tutorialActive]);

  // Custom Audio Track Playback Sync
  useEffect(() => {
    const el = audioElRef.current;
    if (!el) return;
    const s = managerRef.current!.state.settings;
    el.volume = s.muted ? 0 : s.masterVolume * s.radioVolume;
  }, [hudVersion]);

  useEffect(() => {
    const el = audioElRef.current;
    if (!el) return;
    const track = tracks[activeTrackIndex];
    if (!track || !customPlaying) {
      el.pause();
      return;
    }
    const resolvedUrl = new URL(track.url, window.location.href).href;
    if (el.src !== resolvedUrl) {
      el.src = track.url;
    }
    void el.play().catch(() => {
      setCustomPlaying(false);
    });
  }, [tracks, activeTrackIndex, customPlaying]);

  useEffect(() => {
    const engine = soundRef.current;
    const mgr = managerRef.current;
    return () => {
      engine.dispose();
      mgr?.dispose();
    };
  }, []);

  const handleToggleFm = useCallback(() => {
    ensureAudio();
    setFmActive((prev) => {
      const next = !prev;
      if (next) setCustomPlaying(false);
      soundRef.current.setBuiltInRadioPlaying(next);
      return next;
    });
  }, [ensureAudio]);

  const handleAddSongs = useCallback(
    (files: FileList) => {
      ensureAudio();
      const added: CustomTrack[] = Array.from(files).map((f, idx) => ({
        id: `trk_${Date.now()}_${idx}`,
        name: f.name.replace(/\.[^/.]+$/, ''),
        url: URL.createObjectURL(f),
      }));
      setTracks((prev) => {
        const nextList = [...prev, ...added];
        if (prev.length === 0 && added.length > 0) {
          setActiveTrackIndex(0);
          setFmActive(false);
          soundRef.current.setBuiltInRadioPlaying(false);
          setCustomPlaying(true);
        }
        return nextList;
      });
    },
    [ensureAudio]
  );

  const handlePlayTrack = useCallback(
    (index: number) => {
      ensureAudio();
      setFmActive(false);
      soundRef.current.setBuiltInRadioPlaying(false);
      setActiveTrackIndex(index);
      setCustomPlaying(true);
    },
    [ensureAudio]
  );

  const handleToggleCustomPlay = useCallback(() => {
    ensureAudio();
    setCustomPlaying((prev) => {
      const next = !prev;
      if (next) {
        setFmActive(false);
        soundRef.current.setBuiltInRadioPlaying(false);
      }
      return next;
    });
  }, [ensureAudio]);

  const handleNextTrack = useCallback(() => {
    if (tracks.length === 0) return;
    setActiveTrackIndex((i) => (i + 1) % tracks.length);
    setCustomPlaying(true);
  }, [tracks.length]);

  const handleRemoveTrack = useCallback((id: string) => {
    setTracks((prev) => {
      const victim = prev.find((t) => t.id === id);
      if (victim && victim.url.startsWith('blob:')) URL.revokeObjectURL(victim.url);
      const filtered = prev.filter((t) => t.id !== id);
      if (filtered.length === 0) {
        setCustomPlaying(false);
        setActiveTrackIndex(0);
      } else {
        setActiveTrackIndex((idx) => Math.min(idx, filtered.length - 1));
      }
      return filtered;
    });
  }, []);

  const clientToLogical = useCallback(
    (clientX: number, clientY: number): { lx: number; ly: number } | null => {
      const canvas = canvasRef.current;
      if (!canvas) return null;
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      return {
        lx: ((clientX - rect.left) / rect.width) * LOGICAL_W,
        ly: ((clientY - rect.top) / rect.height) * LOGICAL_H,
      };
    },
    []
  );

  const handleCanvasPointerMove = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      const s = managerRef.current!.state;
      if (s.phase !== 'PLAYING' || s.paused || anyModalOpen || isPortrait) {
        rendererRef.current.setHover(null);
        setHoverCursor(false);
        return;
      }
      const pos = clientToLogical(e.clientX, e.clientY);
      if (!pos) return;
      const hit = rendererRef.current.hitTest(s, pos.lx, pos.ly);
      rendererRef.current.setHover(hit);
      setHoverCursor(hit !== null);
    },
    [anyModalOpen, clientToLogical, isPortrait]
  );

  const handleCanvasPointerDown = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      const mgr = managerRef.current!;
      const s = mgr.state;
      if (s.phase !== 'PLAYING' || s.paused || anyModalOpen || isPortrait) return;
      ensureAudio();

      // In Driver Mode, clicking door toggles door directly; AI Khalasi handles passengers
      const pos = clientToLogical(e.clientX, e.clientY);
      if (!pos) return;
      const hit = rendererRef.current.hitTest(s, pos.lx, pos.ly);

      if (s.career.role === 'driver') {
        if (hit?.kind === 'door') {
          mgr.toggleDriverDoor();
          syncHud();
        }
        return;
      }

      if (!hit) {
        if (s.selectedPassengerId) {
          mgr.walkToPassenger(null);
          syncHud();
        }
        return;
      }

      if (hit.kind === 'curb' && hit.id) {
        mgr.callOut(hit.id);
        syncHud();
        return;
      }
      if (hit.kind === 'passenger' && hit.id) {
        mgr.walkToPassenger(hit.id);
        syncHud();
        return;
      }
      if (hit.kind === 'aisle' && typeof hit.wx === 'number') {
        mgr.walkToAisle(hit.wx);
        syncHud();
        return;
      }
      if (hit.kind === 'door') {
        mgr.slapRoof();
        syncHud();
        return;
      }
      if (hit.kind === 'driver') {
        s.driver.speech = 'बिस्तारै, आरामले काम गर भाइ।';
        s.driver.speechTimer = 3.0;
        mgr.events.emit('PLAYER_INTERACTED', {
          targetKind: 'driver',
          khalasiX: s.khalasiX,
        });
        syncHud();
      }
    },
    [anyModalOpen, clientToLogical, ensureAudio, isPortrait, syncHud]
  );

  const handleHandBackChange = useCallback(
    (passengerId: string, changeGiven: number) => {
      ensureAudio();
      managerRef.current!.handBackChange(passengerId, changeGiven);
      persistNow();
      syncHud();
    },
    [ensureAudio, persistNow, syncHud]
  );

  const handleResolveDispute = useCallback(
    (passengerId: string, action: 'apologize' | 'bluff') => {
      ensureAudio();
      managerRef.current!.resolveDispute(passengerId, action);
      persistNow();
      syncHud();
    },
    [ensureAudio, persistNow, syncHud]
  );

  const handleResolveUnderpayment = useCallback(
    (passengerId: string, action: 'request_balance' | 'forgive') => {
      ensureAudio();
      managerRef.current!.resolveUnderpayment(passengerId, action);
      persistNow();
      syncHud();
    },
    [ensureAudio, persistNow, syncHud]
  );

  const handleResolveStudentCard = useCallback(
    (passengerId: string, decision: 'accept_discount' | 'reject_full') => {
      ensureAudio();
      managerRef.current!.resolveStudentCard(passengerId, decision);
      persistNow();
      syncHud();
    },
    [ensureAudio, persistNow, syncHud]
  );

  const handleGuide = useCallback(
    (passengerId: string) => {
      ensureAudio();
      managerRef.current!.guidePassenger(passengerId);
      syncHud();
    },
    [ensureAudio, syncHud]
  );

  const handleMoveSeat = useCallback(
    (passengerId: string) => {
      ensureAudio();
      managerRef.current!.moveSeat(passengerId);
      syncHud();
    },
    [ensureAudio, syncHud]
  );

  const handleUpdateSettings = useCallback(
    (patch: Partial<GameSettings>) => {
      const s = managerRef.current!.state;
      s.settings = { ...s.settings, ...patch };
      soundRef.current.applySettings(s.settings);
      persistNow();
      syncHud();
    },
    [persistNow, syncHud]
  );

  // Keyboard controls for Khalasi walking AND Playable Driver Mode (W/S/Space/H)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isPortrait) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      const mgr = managerRef.current!;
      const s = mgr.state;

      if (e.key === 'Escape') {
        e.preventDefault();
        if (anyModalOpen) {
          closeAllOverlays();
        } else if (radioOpen) {
          setRadioOpen(false);
        } else if (s.selectedPassengerId) {
          mgr.walkToPassenger(null);
          syncHud();
        } else if (s.phase === 'PLAYING') {
          mgr.setPaused(!s.paused);
          syncHud();
        }
        return;
      }

      if (s.phase === 'TITLE') {
        if (!anyModalOpen && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          if (savedCareer) handleContinue();
          else handleStartNew();
        }
        return;
      }

      if (s.phase !== 'PLAYING' || s.paused) return;

      if (!e.repeat && (e.key === 'g' || e.key === 'G')) {
        e.preventDefault();
        setLeaderboardOpen(false);
        setObjectivesOpen(false);
        setCareerOpen((prev) => !prev);
        return;
      }
      if (!e.repeat && (e.key === 'l' || e.key === 'L')) {
        e.preventDefault();
        setCareerOpen(false);
        setObjectivesOpen(false);
        setLeaderboardOpen((prev) => !prev);
        return;
      }
      if (!e.repeat && (e.key === 'o' || e.key === 'O')) {
        e.preventDefault();
        setCareerOpen(false);
        setLeaderboardOpen(false);
        setObjectivesOpen((prev) => !prev);
        return;
      }

      if (anyModalOpen) return;

      // Driver Mode keyboard controls
      if (s.career.role === 'driver') {
        if (e.key === 'w' || e.key === 'W' || e.key === 'ArrowUp' || e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') {
          e.preventDefault();
          mgr.setDriverInput({ throttle: true });
          syncHud();
          return;
        }
        if (e.key === 's' || e.key === 'S' || e.key === 'ArrowDown' || e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') {
          e.preventDefault();
          mgr.setDriverInput({ brake: true });
          syncHud();
          return;
        }
        if (!e.repeat && e.key === ' ') {
          e.preventDefault();
          ensureAudio();
          mgr.toggleDriverDoor();
          syncHud();
          return;
        }
        if (!e.repeat && (e.key === 'h' || e.key === 'H')) {
          e.preventDefault();
          ensureAudio();
          mgr.soundHorn();
          syncHud();
          return;
        }
        return;
      }

      // Khalasi Mode keyboard controls
      if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') {
        keysRef.current.left = true;
        return;
      }
      if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') {
        keysRef.current.right = true;
        return;
      }

      if (e.repeat) return;
      if (e.key === ' ') {
        e.preventDefault();
        ensureAudio();
        mgr.slapRoof();
        syncHud();
      } else if (e.key === 'c' || e.key === 'C') {
        e.preventDefault();
        ensureAudio();
        mgr.callOut();
        syncHud();
      } else if (e.key === 't' || e.key === 'T') {
        e.preventDefault();
        ensureAudio();
        if (mgr.buyChiyaBreak().ok) {
          persistNow();
        }
        syncHud();
      } else if (e.key === 'e' || e.key === 'E') {
        if (keysRef.current.left || keysRef.current.right) return;
        e.preventDefault();
        ensureAudio();
        mgr.interactNearest();
        syncHud();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const mgr = managerRef.current!;
      if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') {
        keysRef.current.left = false;
        mgr.setDriverInput({ brake: false });
      } else if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') {
        keysRef.current.right = false;
        mgr.setDriverInput({ throttle: false });
      } else if (e.key === 'w' || e.key === 'W' || e.key === 'ArrowUp') {
        mgr.setDriverInput({ throttle: false });
      } else if (e.key === 's' || e.key === 'S' || e.key === 'ArrowDown') {
        mgr.setDriverInput({ brake: false });
      }
    };

    const onBlur = () => {
      keysRef.current.left = false;
      keysRef.current.right = false;
      touchDirRef.current = 0;
      managerRef.current?.setDriverInput({ throttle: false, brake: false });
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [
    anyModalOpen,
    closeAllOverlays,
    ensureAudio,
    handleContinue,
    handleStartNew,
    isPortrait,
    persistNow,
    radioOpen,
    savedCareer,
    syncHud,
  ]);

  // Smooth Canvas2D rAF loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (canvas.width !== LOGICAL_W || canvas.height !== LOGICAL_H) {
      canvas.width = LOGICAL_W;
      canvas.height = LOGICAL_H;
    }

    let rafId = 0;
    let timeoutId = 0;
    let cancelled = false;
    let lastTime = performance.now();
    let hudAccum = 0;
    let saveAccum = 0;

    const scheduleNext = (frameDurationMs: number) => {
      if (cancelled) return;
      if (frameDurationMs > 14) {
        timeoutId = window.setTimeout(() => {
          if (!cancelled) rafId = requestAnimationFrame(frame);
        }, 20);
      } else {
        rafId = requestAnimationFrame(frame);
      }
    };

    const frame = (now: number) => {
      if (cancelled) return;
      const frameStart = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const mgr = managerRef.current!;
      const s = mgr.state;
      const effectivelyPaused = s.paused || anyModalOpen || isPortrait;
      let steppedDt = 0;
      if (!effectivelyPaused) {
        if (s.career.role === 'khalasi') {
          const walkDir =
            touchDirRef.current !== 0
              ? touchDirRef.current
              : ((keysRef.current.right ? 1 : 0) - (keysRef.current.left ? 1 : 0));
          if (walkDir !== 0) {
            mgr.moveKhalasi(walkDir as -1 | 1, dt);
          } else if (s.khalasiTargetX === null) {
            s.khalasiMoving = false;
          }
        }
        steppedDt = mgr.step(dt, anyModalOpen || isPortrait);
      } else {
        mgr.clock.setPaused(true);
      }

      const signals = mgr.drainAudioSignals();
      for (const sig of signals) {
        soundRef.current.handleSignal(sig);
        if (sig.type === 'month_passed') {
          saveCareer(s);
          if (
            s.lastSettlement &&
            s.lastSettlement.journeyId !== shownSettlementIdRef.current
          ) {
            presentSettlement(s.lastSettlement);
          }
        }
      }
      soundRef.current.updateEngineHum(
        s.busSpeed,
        s.driver.state,
        s.phase === 'PLAYING' && !effectivelyPaused
      );

      if (document.body.dataset.driverState !== s.driver.state) {
        document.body.dataset.driverState = s.driver.state;
      }
      if (document.body.dataset.congestion !== s.traffic.congestion) {
        document.body.dataset.congestion = s.traffic.congestion;
      }
      document.body.dataset.trafficCount = String(s.traffic.vehicles.length);

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      rendererRef.current.render(ctx, s, effectivelyPaused ? 0 : steppedDt);

      if (s.phase === 'PLAYING' && !effectivelyPaused) {
        hudAccum += dt;
        if (hudAccum >= 0.25) {
          hudAccum = 0;
          setHudVersion((v) => v + 1);

          let nextBubble: SpeechBubbleItem | null = null;
          const script = s.settings.nepaliScript ?? 'roman';
          const makeBubble = (
            id: string,
            speaker: string,
            text: string,
            wx: number,
            wy: number
          ): SpeechBubbleItem => {
            const pt = rendererRef.current.worldToLogical(s, wx, wy);
            return {
              id,
              speaker: formatNepali(speaker, script),
              text: formatNepali(text, script),
              leftPct: Math.max(16, Math.min(84, (pt.lx / LOGICAL_W) * 100)),
              topPct: Math.max(16, Math.min(54, (pt.ly / LOGICAL_H) * 100)),
            };
          };

          const talkingPax = s.passengers.find(
            (p) => p.speech && p.speechTimer > 0 && p.state !== 'exiting'
          );
          const talkingPed = s.curbCommuters.find(
            (c) => c.speech && c.speechTimer > 0
          );

          if (talkingPax && talkingPax.speech) {
            nextBubble = makeBubble(
              talkingPax.id,
              talkingPax.name,
              talkingPax.speech,
              talkingPax.x,
              talkingPax.y - 108
            );
          } else if (s.driver.speech) {
            nextBubble = makeBubble(
              'driver',
              s.career.role === 'driver' ? s.profile.displayName : s.driver.name,
              s.driver.speech,
              DRIVER_POS.x - 36,
              DRIVER_POS.y - 108
            );
          } else if (s.khalasiSpeech) {
            nextBubble = makeBubble(
              'khalasi',
              s.career.role === 'driver' ? 'कान्छा खलासी' : 'खलासी',
              s.khalasiSpeech,
              s.khalasiX - 10,
              KHALASI_POS.y - 105
            );
          } else if (talkingPed && talkingPed.speech) {
            nextBubble = makeBubble(
              talkingPed.id,
              talkingPed.name,
              talkingPed.speech,
              talkingPed.x,
              (typeof talkingPed.y === 'number' ? talkingPed.y : 378) - 88
            );
          }
          setBubble(nextBubble);
        }
      }

      saveAccum += dt;
      if (saveAccum >= 12 && s.phase === 'PLAYING') {
        saveAccum = 0;
        saveCareer(s);
      }

      scheduleNext(performance.now() - frameStart);
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      window.clearTimeout(timeoutId);
    };
  }, [anyModalOpen, isPortrait, presentSettlement]);

  const manager = managerRef.current!;
  const state = manager.state;
  const selectedPassenger = state.selectedPassengerId
    ? state.passengers.find(
        (p) => p.id === state.selectedPassengerId && p.state !== 'exiting'
      ) ?? null
    : null;

  return (
    <main className="relative flex h-[100dvh] w-[100dvw] items-center justify-center overflow-hidden bg-[#1a1214] select-none">
      <audio ref={audioElRef} onEnded={handleNextTrack} />

      <div className="relative aspect-video max-h-full w-full max-w-[177.78dvh] overflow-hidden bg-[#1a1214] shadow-2xl">
        <canvas
          ref={canvasRef}
          data-testid="game-canvas"
          onPointerMove={handleCanvasPointerMove}
          onPointerDown={handleCanvasPointerDown}
          className={`block h-full w-full ${hoverCursor ? 'cursor-pointer' : 'cursor-default'}`}
        />

        {/* Single quiet speech bubble ONLY when someone actually speaks */}
        {state.phase === 'PLAYING' && !state.paused && !anyModalOpen && bubble && (
          <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
            <div
              style={{
                left: `${bubble.leftPct}%`,
                top: `${Math.max(44, bubble.topPct)}%`,
              }}
              className="absolute max-w-[11rem] -translate-x-1/2 -translate-y-full rounded-xl border border-[#4a342d] bg-[#fdf5e6]/95 px-2.5 py-1 text-[#241618] shadow-[0_4px_12px_rgba(20,12,13,0.35)] sm:max-w-[16rem] sm:px-3 sm:py-1.5"
            >
              <div className="text-[0.65rem] font-bold text-[#8c4836]">
                {bubble.speaker}
              </div>
              <div className="text-[0.75rem] leading-snug font-semibold">
                {bubble.text}
              </div>
            </div>
          </div>
        )}

        {/* Contextual Dynamic Kathmandu Event Card */}
        {state.phase === 'PLAYING' &&
          !state.paused &&
          !anyModalOpen &&
          state.dynamicEvents.active && (
            <EventBanner
              event={state.dynamicEvents.active}
              script={state.settings.nepaliScript ?? 'roman'}
              onResolve={(choice) => {
                ensureAudio();
                manager.resolveEvent(choice);
                persistNow();
                syncHud();
              }}
            />
          )}

        {state.phase === 'PLAYING' && tutorialActive && !anyModalOpen && (
          <TutorialCoach
            state={state}
            isTouch={
              typeof window !== 'undefined' &&
              typeof window.matchMedia === 'function' &&
              window.matchMedia('(pointer: coarse)').matches
            }
            onFinish={() => {
              markTutorialDone();
              setTutorialActive(false);
            }}
          />
        )}

        {/* Achievement Unlock Toast */}
        {state.phase === 'PLAYING' &&
          !anyModalOpen &&
          state.recentAchievementBanner && (
            <div className="pointer-events-none absolute bottom-16 left-1/2 z-20 -translate-x-1/2">
              <div className="rounded-lg border-2 border-[#f4be55] bg-[#241819]/95 px-4 py-1.5 text-center text-xs font-extrabold text-[#fff4dc]">
                🏆 {state.recentAchievementBanner.title}
              </div>
            </div>
          )}

        {/* Quiet Month Milestone Banner */}
        {state.phase === 'PLAYING' &&
          !state.dynamicEvents.active &&
          state.monthBannerText && (
            <div className="pointer-events-none absolute top-14 left-1/2 z-20 -translate-x-1/2">
              <div className="rounded-lg border border-[#d6aa5c] bg-[#241819]/92 px-4 py-1.5 text-center text-xs font-semibold text-[#f7ecd7]">
                {state.monthBannerText}
              </div>
            </div>
          )}

        {state.phase === 'TITLE' && (
          <TitleScreen
            saved={savedCareer}
            nepaliScript={state.settings.nepaliScript ?? 'roman'}
            onToggleScript={(nepaliScript) =>
              handleUpdateSettings({ nepaliScript })
            }
            onStartNew={handleStartNew}
            onContinue={handleContinue}
            onOpenCareer={() => {
              setCareerInitialTab('career');
              setCareerOpen(true);
            }}
            onOpenLeaderboard={() => setLeaderboardOpen(true)}
            onOpenObjectives={() => setObjectivesOpen(true)}
            onOpenSettings={() => setTitleSettingsOpen(true)}
            onOpenChat={() => setChatOpen(true)}
          />
        )}

        {state.phase === 'PLAYING' && (
          <HudTopBar
            state={state}
            radioOpen={radioOpen}
            radioPlaying={fmActive || customPlaying}
            adCooldownSec={adCooldownSec}
            onBuyChiya={() => {
              ensureAudio();
              if (manager.buyChiyaBreak().ok) {
                persistNow();
              }
              syncHud();
            }}
            onToggleRadio={() => setRadioOpen((v) => !v)}
            onOpenAd={() => {
              setRadioOpen(false);
              setAdOpen(true);
            }}
            onOpenChat={() => {
              setRadioOpen(false);
              setChatOpen(true);
            }}
            onOpenCareer={() => {
              setRadioOpen(false);
              setCareerInitialTab('career');
              setCareerOpen(true);
            }}
            onOpenLeaderboard={() => {
              setRadioOpen(false);
              setLeaderboardOpen(true);
            }}
            onOpenObjectives={() => {
              setRadioOpen(false);
              setObjectivesOpen(true);
            }}
            onPause={() => {
              manager.setPaused(true);
              syncHud();
            }}
          />
        )}

        {/* Driver Mode Controls OR Mobile Touch Khalasi Controls */}
        {state.phase === 'PLAYING' && !state.paused && !anyModalOpen && (
          <DriverControlsBar
            state={state}
            onThrottleChange={(active) => {
              ensureAudio();
              manager.setDriverInput({ throttle: active });
              syncHud();
            }}
            onBrakeChange={(active) => {
              ensureAudio();
              manager.setDriverInput({ brake: active });
              syncHud();
            }}
            onToggleDoor={() => {
              ensureAudio();
              manager.toggleDriverDoor();
              syncHud();
            }}
            onSoundHorn={() => {
              ensureAudio();
              manager.soundHorn();
              syncHud();
            }}
            onSwitchRole={() => {
              manager.setRole('khalasi');
              persistNow();
              syncHud();
            }}
            onKhalasiHoldDir={(dir) => {
              touchDirRef.current = dir;
            }}
            onKhalasiInteract={() => {
              ensureAudio();
              manager.interactNearest();
              syncHud();
            }}
            onKhalasiCallOut={() => {
              ensureAudio();
              manager.callOut();
              syncHud();
            }}
            onKhalasiSlapRoof={() => {
              ensureAudio();
              manager.slapRoof();
              syncHud();
            }}
          />
        )}

        {/* Microbus Stereo & Custom Song Uploader Drawer */}
        {state.phase === 'PLAYING' && radioOpen && !anyModalOpen && (
          <RadioDrawer
            fmActive={fmActive}
            tracks={tracks}
            activeTrackIndex={activeTrackIndex}
            customPlaying={customPlaying}
            volume={state.settings.radioVolume}
            onToggleFm={handleToggleFm}
            onAddSongs={handleAddSongs}
            onPlayTrack={handlePlayTrack}
            onToggleCustomPlay={handleToggleCustomPlay}
            onNextTrack={handleNextTrack}
            onRemoveTrack={handleRemoveTrack}
            onVolumeChange={(v) => handleUpdateSettings({ radioVolume: v })}
            onClose={() => setRadioOpen(false)}
          />
        )}

        {/* Gentle delayed radio prompt so music doesn't startle players */}
        {state.phase === 'PLAYING' &&
          !state.paused &&
          !anyModalOpen &&
          !radioOpen &&
          radioPromptOpen && (
            <div
              role="dialog"
              aria-label="Bus radio prompt"
              className="pointer-events-auto absolute top-14 right-3 z-30 w-[18.5rem] rounded-xl border-2 border-[#5c4239] bg-[#24191b]/96 p-3.5 text-[#f5e7cf] shadow-[0_10px_24px_rgba(0,0,0,0.65)] sm:right-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="text-xs font-extrabold text-[#f5ca69]">
                  🎶 Microbus Stereo
                </div>
                <button
                  type="button"
                  onClick={() => setRadioPromptOpen(false)}
                  aria-label="Dismiss radio prompt"
                  className="cursor-pointer text-xs text-[#cbb79e] hover:text-white"
                >
                  ✕
                </button>
              </div>
              <p className="mt-1.5 text-xs leading-snug text-[#dfd0ba]">
                {tracks.length} Nepali classics ready on the bus stereo.
              </p>
              <div className="mt-3 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    ensureAudio();
                    setFmActive(false);
                    soundRef.current.setBuiltInRadioPlaying(false);
                    setCustomPlaying(true);
                    setRadioPromptOpen(false);
                  }}
                  className="flex-1 cursor-pointer rounded-lg bg-[#f4be55] px-3 py-1.5 text-xs font-extrabold text-[#231618] hover:bg-[#ffcf6e]"
                >
                  Play Songs
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRadioPromptOpen(false);
                    setRadioOpen(true);
                  }}
                  className="cursor-pointer rounded-lg border border-[#6e5248] bg-[#362628] px-3 py-1.5 text-xs font-bold text-[#f3e3ca] hover:bg-[#473335]"
                >
                  Add Yours
                </button>
              </div>
            </div>
          )}
      </div>

      {/* Papers, Please — Nepali Student ID Inspection Modal */}
      {state.phase === 'PLAYING' &&
        !state.paused &&
        !anyModalOpen &&
        state.career.role === 'khalasi' &&
        selectedPassenger &&
        needsStudentCardCheck(selectedPassenger) && (
          <StudentCardModal
            passenger={selectedPassenger}
            script={state.settings.nepaliScript ?? 'roman'}
            onResolve={handleResolveStudentCard}
            onClose={() => {
              manager.cancelInteraction();
              syncHud();
            }}
          />
        )}

      {/* Tactile Nepali Cash-Pouch */}
      {state.phase === 'PLAYING' &&
        !state.paused &&
        !anyModalOpen &&
        state.career.role === 'khalasi' &&
        selectedPassenger &&
        needsCashPouch(selectedPassenger) && (
          <PassengerCard
            passenger={selectedPassenger}
            script={state.settings.nepaliScript ?? 'roman'}
            onHandBackChange={handleHandBackChange}
            onResolveDispute={handleResolveDispute}
            onResolveUnderpayment={handleResolveUnderpayment}
            onGuide={handleGuide}
            onMoveSeat={handleMoveSeat}
            onClose={() => {
              manager.cancelInteraction();
              syncHud();
            }}
          />
        )}

      {/* Unified Career, Garage & Kathmandu Regulars Modal */}
      {careerOpen && (
        <CareerGarageModal
          state={state}
          initialTab={careerInitialTab}
          onClose={() => setCareerOpen(false)}
          onBuyBus={(idx) => {
            if (manager.buyBus(idx)) {
              persistNow();
              syncHud();
            }
          }}
          onBuyLicense={() => {
            if (manager.buyLicense()) {
              persistNow();
              syncHud();
            }
          }}
          onBuyOwnBus={() => {
            if (manager.buyOwnBus()) {
              setCareerOpen(false);
              persistNow();
              syncHud();
            }
          }}
          onPurchaseUpgrade={(cat) => {
            if (manager.purchaseUpgrade(cat).ok) {
              persistNow();
              syncHud();
            }
          }}
          onRepairBus={(mode) => {
            if (manager.repairBus(mode).ok) {
              persistNow();
              syncHud();
            }
          }}
          onSetPaint={(paintId) => {
            if (manager.setPaint(paintId).ok) {
              persistNow();
              syncHud();
            }
          }}
          onRenameBus={() => {
            // Bus plate & nameplate are locked permanently once registered
          }}
          onSetRole={(role, practice) => {
            manager.setRole(role, { forcePractice: practice });
            persistNow();
            syncHud();
          }}
        />
      )}

      {/* Kathmandu Social Leaderboards Modal */}
      {leaderboardOpen && (
        <LeaderboardModal
          state={state}
          onUpdateProfile={({ avatarColor }) => {
            state.profile.avatarColor = avatarColor;
            persistNow();
            syncHud();
          }}
          onClose={() => setLeaderboardOpen(false)}
        />
      )}

      {/* Daily Objectives, Weekly Challenges & 12 Achievements Modal */}
      {objectivesOpen && (
        <ObjectivesModal
          state={state}
          onClaimObjective={(id) => {
            ensureAudio();
            if (manager.claimObjective(id).ok) {
              persistNow();
              syncHud();
            }
          }}
          onClose={() => setObjectivesOpen(false)}
        />
      )}

      {/* End-of-Loop Transparent Journey Settlement Modal */}
      {activeSettlement && (
        <SettlementModal
          state={state}
          settlement={activeSettlement}
          syncStatus={settlementSyncStatus}
          onContinue={() => {
            setActiveSettlement(null);
            persistNow();
            syncHud();
          }}
          onOpenGarage={() => {
            setActiveSettlement(null);
            setCareerInitialTab('garage');
            setCareerOpen(true);
          }}
        />
      )}

      {/* Pause / Settings Modal */}
      {((state.phase === 'PLAYING' && state.paused && !anyModalOpen) ||
        titleSettingsOpen) && (
        <PauseModal
          settings={state.settings}
          onResume={() => {
            setTitleSettingsOpen(false);
            manager.setPaused(false);
            syncHud();
          }}
          onUpdateSettings={handleUpdateSettings}
          onResetCareer={handleStartNew}
          onBackToTitle={() => {
            persistNow();
            setActiveSessionFlag(false);
            setTitleSettingsOpen(false);
            manager.setPaused(false);
            state.phase = 'TITLE';
            syncHud();
          }}
        />
      )}

      {/* Community Chat & Feedback Modal */}
      {chatOpen && (
        <CommunityChatModal
          defaultName={state.profile.displayName}
          onClose={() => setChatOpen(false)}
        />
      )}

      {/* Register Microbus (Plate Number + Name) Modal */}
      {busSetupOpen && (
        <BusSetupModal
          defaultDisplayName={state.profile.displayName}
          onConfirm={handleConfirmBusSetup}
          onClose={() => setBusSetupOpen(false)}
        />
      )}

      {/* Driver Promoted Celebration */}
      {state.phase === 'DRIVER_PROMOTED' && (
        <DriverPromotedModal
          state={state}
          onContinueEndless={() => {
            state.phase = 'PLAYING';
            syncHud();
          }}
          onStartNewCareer={handleStartNew}
        />
      )}

      {/* In-Bus Sponsor Ad Modal */}
      {adOpen && (
        <BusAdModal
          onClaim={(reward) => {
            ensureAudio();
            state.cash += reward;
            state.lifetimeEarned += reward;
            setAdOpen(false);
            setAdCooldownSec(60);
            persistNow();
            syncHud();
          }}
          onClose={() => setAdOpen(false)}
        />
      )}
      {/* Enforce Landscape-Only Play */}
      <LandscapeGuard isPortrait={isPortrait} />
    </main>
  );
}
