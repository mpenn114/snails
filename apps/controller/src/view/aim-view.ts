import { aimAidFor, limitAimHint, type AimAid } from '@snails/core';
import { technologies } from '@snails/content-base';
import { createAimHint, EyeCamera } from '@snails/render';
import type { AimHint, MatchRenderer } from '@snails/render';
import type { GameSnapshot, WeaponDefinition } from '@snails/core';
import type { AimStore } from '../controls/aim-store';
import { aimHintInput, resolveAim } from './aim-input';
import { computeLanding } from './landing';
import { LandingView, type InsetCamera, type InsetRenderer } from './landing-view';
import { nextTarget, yawToward } from './next-target';

/** Inputs of the 3D aim view. */
export interface AimViewDeps {
  renderer: MatchRenderer;
  store: AimStore;
  /** Weapon lookup by id (the base pack). */
  weapon: (id: string) => WeaponDefinition | undefined;
  /** Where the landing cam panel goes. */
  container: HTMLElement;
  /** The WebGL renderer, once there is one. */
  gl: () => InsetRenderer | null;
  /** True on a struggling phone: the inset refreshes rarely. */
  weak: () => boolean;
  /** Completed technologies of a team (what it has earned to see). */
  researched: (teamId: string) => readonly string[] | undefined;
  now: () => number;
}

/** Arc samples at five sim steps each: enough for the longest lob. */
const SAMPLES = 96;
const EYE_SKIP = 3.5;
/** Time between two live renders of the landing cam, and on a struggling phone (ms). */
const RENDER_EVERY_MS = 140;
const WEAK_EVERY_MS = 600;

/**
 * The 3D half of aiming on the phone: the arc with its landing target, the landing cam and the
 * "next target" turn. Visible only while the local player's aim mode is on. It turns the local
 * snail at once. Pure view: it reads the store and snapshots and owns no rules.
 */
export class AimView {
  private readonly hint: AimHint;
  private readonly landing: LandingView;
  private readonly removers: (() => void)[] = [];
  private snapshot: GameSnapshot | null = null;
  private inset: InsetCamera | null = null;
  private target: string | null = null;
  private requests = 0;
  private readonly eyes = new EyeCamera();

  constructor(private readonly deps: AimViewDeps) {
    const { renderer } = deps;
    this.hint = createAimHint({
      samples: SAMPLES,
      seeThrough: true,
      // Seen from the snail's eyes, the nearest dots would be huge.
      skip: EYE_SKIP,
      isSolid: (p) => renderer.terrainReplica?.grid.isSolid(p) ?? false,
    });
    this.landing = new LandingView(deps.container);
    this.requests = deps.store.state.targetRequest;
    this.removers.push(
      renderer.addLayer(this.hint.layer),
      renderer.addLayer({
        name: 'snail-eyes',
        updater: (dt, _state, real = dt) => {
          const camera = renderer.view?.camera;
          if (camera) this.eyes.update(camera, real);
        },
      }),
      renderer.addLayer({ name: 'landing-cam', updater: () => this.drawInset() }),
      deps.store.subscribe(() => this.onStore()),
    );
  }

  /** A mapped snapshot arrived (names the active snail and carries its server-side aim). */
  onSnapshot(snapshot: GameSnapshot): void {
    this.snapshot = snapshot;
    this.refresh();
  }

  /** Releases the layers and the subscription. */
  dispose(): void {
    for (const remove of this.removers) remove();
    this.deps.renderer.facing.set(null);
    this.hint.dispose();
    this.landing.dispose();
  }

  private onStore(): void {
    const { targetRequest, myTurn } = this.deps.store.state;
    if (!myTurn) this.target = null;
    if (targetRequest !== this.requests) {
      this.requests = targetRequest;
      this.turnToNext();
    }
    this.refresh();
  }

  private turnToNext(): void {
    const snap = this.snapshot;
    const id = snap?.turn.activeSnailId;
    if (!snap || !id) return;
    const next = nextTarget(snap.teams, id, this.target);
    const me = snap.teams.flatMap((t) => t.snails).find((n) => n.id === id);
    if (!next || !me) return;
    this.target = next.id;
    const aim = resolveAim(this.deps.store.state.aim, me.aim);
    this.deps.store.setAim(aim.angle, aim.power, yawToward(me.position, next.position));
  }

  private refresh(): void {
    const { store, weapon, renderer } = this.deps;
    const s = store.state;
    const id = this.snapshot?.turn.activeSnailId ?? null;
    const team = this.snapshot?.teams.find((t) => t.snails.some((n) => n.id === id));
    const snail = team?.snails.find((n) => n.id === id);
    const yaw = s.myTurn ? s.aim?.facing : undefined;
    const bare = s.myTurn && s.aimMode;
    renderer.facing.set(
      id && (bare || yaw !== undefined) ? { snailId: id, facing: yaw, bare } : null,
    );
    const def = s.weaponId ? weapon(s.weaponId) : undefined;
    if (!bare || !id || !snail || !team || !def) return this.hide();
    const aim = resolveAim(s.aim, snail.aim);
    this.lookFrom(snail, aim);
    const aid = aimAidFor(this.deps.researched(team.id), technologies);
    this.showAids(aid, aimHintInput(id, def, aim), def, aim);
  }

  private lookFrom(
    snail: { id: string; position: { x: number; y: number; z: number }; facing: number },
    aim: { angle: number; facing?: number },
  ): void {
    const grid = this.deps.renderer.terrainReplica?.grid;
    const others = (this.snapshot?.teams ?? [])
      .flatMap((t) => t.snails)
      .filter((n) => n.id !== snail.id && n.alive)
      .map((n) => n.position);
    this.eyes.set(
      {
        position: snail.position,
        facing: aim.facing ?? snail.facing,
        angle: aim.angle,
        zoom: this.deps.store.state.zoom,
      },
      { others, ...(grid ? { isSolid: (p) => grid.isSolid(p) } : {}) },
    );
  }

  /** Draws only what the team's research has earned. */
  private showAids(
    aid: AimAid,
    input: ReturnType<typeof aimHintInput>,
    def: WeaponDefinition,
    aim: { angle: number; power: number; facing?: number },
  ): void {
    this.hint.set(limitAimHint(aid, input));
    const grid = this.deps.renderer.terrainReplica?.grid;
    const show = aid === 'full' && input && grid && this.snapshot;
    this.landing.set(show ? computeLanding(this.snapshot as GameSnapshot, grid, def, aim) : null);
  }

  private drawInset(): void {
    const { renderer, gl, weak, now } = this.deps;
    const view = renderer.view;
    const g = gl();
    const snap = this.snapshot;
    const me = snap?.teams.flatMap((t) => t.snails).find((n) => n.id === snap.turn.activeSnailId);
    if (!view || !g || !snap || !me) return;
    this.inset ??= view.camera.clone() as unknown as InsetCamera;
    this.landing.render(now(), weak() ? WEAK_EVERY_MS : RENDER_EVERY_MS, {
      renderer: g,
      scene: view.scene,
      camera: this.inset,
      from: me.position,
      positions: new Map(snap.teams.flatMap((t) => t.snails.map((n) => [n.id, n.position]))),
    });
  }

  private hide(): void {
    this.eyes.set(null);
    this.hint.set(null);
    this.landing.set(null);
  }
}
