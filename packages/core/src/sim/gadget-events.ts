import type { MapObjectKind, Vec3 } from '../state/types.js';
import type { FillShape } from '../terrain/fill.js';
import type { ChunkId } from '../terrain/sdf-grid.js';

/** A wall of terrain grew (`fill` effect); clients apply it to their replica. */
export interface TerrainFilledEvent extends FillShape {
  type: 'terrainFilled';
  chunks: ChunkId[];
}

/** Snails near `position` were yanked towards it (`pull` effect). */
export interface SnailsPulledEvent {
  type: 'snailsPulled';
  position: Vec3;
  radius: number;
}

/** A mine was dropped. */
export interface ObjectAddedEvent {
  type: 'objectAdded';
  objectId: string;
  kind: MapObjectKind;
  position: Vec3;
}

/** A barrel or mine started counting down. */
export interface ObjectTriggeredEvent {
  type: 'objectTriggered';
  objectId: string;
  kind: MapObjectKind;
  position: Vec3;
}

/** A map object is gone. */
export interface ObjectRemovedEvent {
  type: 'objectRemoved';
  objectId: string;
  kind: MapObjectKind;
  position: Vec3;
  reason: 'exploded' | 'water' | 'expired';
}

/** A snail or projectile bounced off a mushroom. */
export interface MushroomBouncedEvent {
  type: 'mushroomBounced';
  objectId: string;
  position: Vec3;
}

/** A snail drew into its shell. */
export interface SnailShelledEvent {
  type: 'snailShelled';
  snailId: string;
}

/** A King of the Hill hatchling appeared. */
export interface SnailRespawnedEvent {
  type: 'snailRespawned';
  snailId: string;
  teamId: string;
  position: Vec3;
}

/** Events of walls, vortexes, mines, barrels and mushrooms. */
export type GadgetEvent =
  | SnailShelledEvent
  | SnailRespawnedEvent
  | TerrainFilledEvent
  | SnailsPulledEvent
  | ObjectAddedEvent
  | ObjectTriggeredEvent
  | ObjectRemovedEvent
  | MushroomBouncedEvent;
