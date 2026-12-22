import { AreaLayer } from './area-layer.js';
import { CrateLayer } from './crate-layer.js';
import { HillLayer } from './hill-layer.js';
import { ObjectLayer } from './object-layer.js';
import { ScheduledLayer } from './scheduled-layer.js';

/** The layers that draw the items lying in the world. */
export function makeItemLayers() {
  return {
    areas: new AreaLayer(),
    scheduled: new ScheduledLayer(),
    crates: new CrateLayer(),
    objects: new ObjectLayer(),
    hill: new HillLayer(),
  };
}
