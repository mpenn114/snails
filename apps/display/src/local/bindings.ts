/** What the local player can do; devices are mapped onto these, so rebinding is a table edit. */
export type Action =
  | 'forward'
  | 'back'
  | 'turnLeft'
  | 'turnRight'
  | 'aimUp'
  | 'aimDown'
  | 'jump'
  | 'backflip'
  | 'fire'
  | 'shoot'
  | 'aimMode'
  | 'powerUp'
  | 'powerDown'
  | 'cancel'
  | 'weaponNext'
  | 'weaponPrev'
  | 'research'
  | 'endTurn'
  | 'menu'
  | `slot${1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9}`;

/** `KeyboardEvent.code` to action. */
export const KEY_BINDINGS: Readonly<Record<string, Action>> = {
  KeyW: 'forward',
  KeyS: 'back',
  KeyA: 'turnLeft',
  KeyD: 'turnRight',
  ArrowLeft: 'turnLeft',
  ArrowRight: 'turnRight',
  ArrowUp: 'aimUp',
  ArrowDown: 'aimDown',
  Space: 'jump',
  KeyF: 'fire',
  Enter: 'fire',
  KeyQ: 'weaponPrev',
  KeyE: 'weaponNext',
  Tab: 'research',
  KeyX: 'endTurn',
  KeyB: 'backflip',
  KeyV: 'aimMode',
  Escape: 'menu',
  ...Object.fromEntries(
    Array.from({ length: 9 }, (_, i) => [`Digit${i + 1}`, `slot${i + 1}` as Action]),
  ),
};

/** Standard-mapping gamepad button index to action. */
export const PAD_BUTTONS: Readonly<Record<number, Action>> = {
  0: 'jump',
  1: 'cancel',
  2: 'shoot',
  3: 'research',
  4: 'weaponPrev',
  5: 'weaponNext',
  6: 'aimMode',
  7: 'shoot',
  8: 'endTurn',
  9: 'menu',
  11: 'backflip',
  12: 'powerUp',
  13: 'powerDown',
  14: 'turnLeft',
  15: 'turnRight',
};

/** Stick deflection ignored around the centre. */
export const PAD_DEADZONE = 0.3;

/** Actions held by the sticks: left stick crawls and turns, right stick aims (both axes). */
export function stickActions(axes: readonly number[]): Action[] {
  const [lx = 0, ly = 0, rx = 0, ry = 0] = axes;
  const out: Action[] = [];
  if (lx < -PAD_DEADZONE || rx < -PAD_DEADZONE) out.push('turnLeft');
  if (lx > PAD_DEADZONE || rx > PAD_DEADZONE) out.push('turnRight');
  if (ly < -PAD_DEADZONE) out.push('forward');
  if (ly > PAD_DEADZONE) out.push('back');
  if (ry < -PAD_DEADZONE) out.push('aimUp');
  if (ry > PAD_DEADZONE) out.push('aimDown');
  return out;
}
