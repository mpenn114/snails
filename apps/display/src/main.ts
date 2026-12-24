import { mountCameraProbe } from './match/camera-probe';
import {
  MatchRenderer,
  QUALITY_TIERS,
  createAimHint,
  createGameView,
  motionConfig,
  resolveReducedMotion,
  pickDefaultTier,
  detectGpu,
  injectTheme,
  showLoadingScreen,
  createCappedScheduler,
  createTvPerf,
} from '@snails/render';
import type { TvPerf } from '@snails/render';
import type { QualityTier } from '@snails/render';
import type { GameSnapshot, Vec3 } from '@snails/core';
import { aimWithCamera, mountManualCamera } from './match/camera-controls';
import { mountReplayTag } from './hud/replay-tag';
import { createDisplayAudio } from './audio/display-audio';
import { DisplayClient, relativeWsUrl } from './net/client';
import { fetchInfo, buildJoinUrl } from './lobby/lobby-logic';
import { mountHelpPanel } from './lobby/help-panel';
import { mountLobbyScreen } from './lobby/lobby-view';
import { mountFrontDoor } from './lobby/front-door';
import type { LobbyModel } from './lobby/lobby-view';
import { MatchAdapter } from './match/match-adapter';
import { bannerText, mountBanner } from './match/research-banner';
import { teamHatLookup } from '@snails/render';
import { technologies } from '@snails/content-base';
import { buildTerrainInit } from './match/terrain-init';
import { mountDebugOverlay } from './debug/debug-overlay';
import { createTerrainProbe } from './debug/terrain-probe';
import { TERRAIN_TEXTURES } from './terrain-textures';
import { createBroadcast } from './hud/broadcast';
import { createDisplaySynth, mountHostControls } from './hud/host-controls';
import { mountSocial } from './hud/social';
import { loadPrefs, safeStorage } from './hud/preferences';
import { rosterFacts } from './hud/roster';

injectTheme(document);

const canvas = document.getElementById('view') as HTMLCanvasElement;
const params = new URLSearchParams(location.search);

function chooseTier(): QualityTier {
  const forced = QUALITY_TIERS.find((t) => t === params.get('tier')) ?? loadPrefs().tier;
  if (forced) return forced;
  return pickDefaultTier({
    isMobile: /Android|iPhone|iPad/i.test(navigator.userAgent),
    dpr: window.devicePixelRatio,
    hardwareConcurrency: navigator.hardwareConcurrency || 4,
    gpuHint: detectGpu(document),
  });
}

const tier = chooseTier();
const motion = motionConfig(
  resolveReducedMotion(
    location.search,
    loadPrefs().reducedMotion ?? matchMedia('(prefers-reduced-motion: reduce)').matches,
  ),
);
// A tier in the URL or the menu is manual quality; otherwise the game adapts to the machine.
const perf = createTvPerf({
  doc: document,
  now: () => performance.now(),
  storage: safeStorage(),
  auto: !QUALITY_TIERS.some((t) => t === params.get('tier')) && !loadPrefs().tier,
});
window.addEventListener('keydown', (e) => {
  if (e.key !== 'F3' && e.key.toLowerCase() !== 'p') return;
  if (e.target instanceof HTMLInputElement) return;
  e.preventDefault();
  perf.toggleOverlay();
});
const renderer = new MatchRenderer({
  now: () => performance.now(),
  modelBaseUrl: `${import.meta.env.BASE_URL}models/`,
  terrainTextures: TERRAIN_TEXTURES,
  rigOptions: { panSlowdown: motion.panSlowdown, shakeScale: motion.shakeScale },
  makeView: ({ bounds, waterLevel }) => {
    let gl: Parameters<TvPerf['attach']>[1] | null = null;
    const view = createGameView(canvas, {
      tier,
      terrainBounds: bounds,
      waterLevel,
      postProcessing: true,
      scheduler: createCappedScheduler({
        base: {
          request: (cb) => window.requestAnimationFrame(cb),
          cancel: (h) => window.cancelAnimationFrame(h),
        },
        now: () => performance.now(),
        getMaxFps: () => 60,
      }),
      // Asking for compile logs makes each program's first use wait on the driver.
      onRenderer: (r) => {
        r.debug.checkShaderErrors = !import.meta.env.PROD;
        gl = r;
      },
    });
    if (gl) perf.attach(view, gl);
    return view;
  },
  cinema: { broadcast: true, onReplay: (reason) => replayTag.show(reason) },
});
renderer.setTier(tier);
const onResize = (): void => renderer.resize(window.innerWidth, window.innerHeight);
window.addEventListener('resize', onResize);
onResize();

const aimHint = createAimHint({
  isSolid: (p) => renderer.terrainReplica?.grid.isSolid(p) ?? false,
});
renderer.addLayer(aimHint.layer);
const root = document.getElementById('lobby-root') as HTMLElement;
const lobby = mountLobbyScreen(root);
const help = mountHelpPanel(root);
const banner = mountBanner(root);
const replayTag = mountReplayTag(root);
mountCameraProbe(renderer, () => latest);
mountManualCamera(canvas, renderer);
let latest: GameSnapshot | null = null;
const techs = new Map(technologies.map((t) => [t.id, t]));
renderer.setTechVisuals((id) => techs.get(id)?.visual);
const broadcast = createBroadcast(renderer, root, Math.random, () => latest?.teams.length ?? 0);
const adapter = new MatchAdapter({
  renderer,
  onResearchRevealed: (r) =>
    banner.show({
      text: bannerText(r.teamName, techs.get(r.techId)?.name ?? r.techId),
      colour: r.colour,
    }),
  aim: aimWithCamera(aimHint, renderer, () => latest),
  buildInit: buildTerrainInit,
  onHud: (m) => broadcast.update(m),
  onMatchStart: (m) => broadcast.start(rosterFacts(m)),
  onSnapshot: (s) => {
    latest = s;
    broadcast.snapshot(s);
  },
  onEvents: (e) => {
    broadcast.events(e);
    if (e.some((x) => x.type === 'matchEnded')) banner.clear();
  },
  onMatchVisible: (visible) => {
    broadcast.setVisible(visible);
    if (!visible) {
      banner.clear();
      replayTag.show(null);
    }
  },
});
// Read by e2e/human: per path, the first sample inside terrain (-1 for a clear one).
(window as unknown as { __snailsArcs: unknown }).__snailsArcs = (paths: Vec3[][]) =>
  paths.map((path) =>
    path.findIndex((p, i) => i > 2 && renderer.terrainReplica?.grid.isSolid(p) === true),
  );
// Read by e2e/human to tell whether the active snail is on screen.
(window as unknown as { __snailsCamera: unknown }).__snailsCamera = () =>
  renderer.cameraRig?.camera;
(window as unknown as { __snailsTerrain: unknown }).__snailsTerrain = createTerrainProbe(
  () => renderer.terrainReplica,
);
const info = fetchInfo((u) => fetch(u));
const client = new DisplayClient(relativeWsUrl(location), params.get('room') ?? undefined);
const debug = mountDebugOverlay(location.search);
client.onMessage = (m) => {
  if (m.type === 'turnStart') perf.turnStarted();
  if (m.type === 'snapshot') debug.onSnapshot(m.tick);
  adapter.handle(m);
  if (m.type === 'matchStarted' && renderer.prewarmed) {
    const task = renderer.prewarmed;
    showLoadingScreen(document.body, task);
    // Unless a rematch replaced this match while it was loading.
    void task.then(() => {
      if (renderer.prewarmed === task) client.send({ type: 'loaded' });
    });
  }
  // After `handle`, which builds the new match's snail layer.
  if (m.type === 'matchStarted') renderer.snailLayer?.setHatOf(teamHatLookup(m.teams));
  if (m.type === 'lobbyState' && m.phase === 'lobby') {
    void info.then((i) => {
      const model: LobbyModel = {
        roomCode: m.roomCode,
        joinUrl: i ? buildJoinUrl(i.joinUrl, m.roomCode) : undefined,
        players: m.players,
        settings: m.settings,
      };
      lobby.update(model);
      help.update(i, m.roomCode);
    });
  } else if (m.type === 'matchStarted') {
    lobby.hide();
    help.hide();
  }
};
// Front door: title diorama, solo play on this computer and the rematch hook. Wraps onMessage.
if (!params.get('demo'))
  mountFrontDoor({
    root: document.getElementById('lobby-root') as HTMLElement,
    renderer,
    client,
    lobby,
    wsUrl: relativeWsUrl(location),
    still: motion.shakeScale === 0,
    dismissVictory: () => broadcast.skip(),
  });
const demo = params.get('demo');
if (demo === 'reel') {
  lobby.hide();
  void import('./harness/reel').then((d) => d.runReel(root, params));
} else if (demo) {
  // Screenshot and design harness: a scripted match instead of a server connection.
  void import('./harness/hud-demo').then((d) =>
    d.runDemo(demo, { renderer, broadcast, root, hideLobby: () => lobby.hide() }),
  );
} else client.connect();

// Audio: synthesised SFX and music bed; `?mute=1` silences it.
const synth = createDisplaySynth(location.search);
const displayAudio = createDisplayAudio(synth);
mountHostControls({
  root,
  synth,
  renderer,
  tier,
  setAutoQuality: (auto) => perf.setAuto(auto),
  reducedMotion: motion.reduced,
  skip: () => {
    if (!renderer.skipReplay()) broadcast.skip();
  },
});
setInterval(() => displayAudio.tick(performance.now()), 100);
const prevOnMessage = client.onMessage;
client.onMessage = (m) => {
  prevOnMessage(m);
  if (m.type !== 'turnStart') return displayAudio.handle(m);
  // The turn fanfare waits for the loading screen, should the server have given up on us.
  void (renderer.prewarmed ?? Promise.resolve()).then(() => displayAudio.handle(m));
};
mountSocial(client, renderer, root, broadcast);
