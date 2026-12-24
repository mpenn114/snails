# Changelog

All notable changes to Snails are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/). The release workflow publishes the section matching a
pushed tag `vX.Y.Z` as the release notes.

## [Unreleased]

## [1.0.0] - 2026-12-25

The Christmas edition: nearly everything has been rebuilt after two rounds of playtesting.

### Aiming

- Aim through your snail's own eyes, with a crosshair and a power meter. Drag to look, set the
  power, tap Fire. The view follows the shot and returns.
- Shots go where the crosshair looks. A wall right in front of you turns it red and Fire refuses,
  instead of blowing you up.
- Research earns help: Eye Stalk Optics shows the first part of the arc, the Great Spiral Oracle
  all of it.
- The radar shows which way you are facing, and turns with your finger while you aim.

### Movement and maps

- Snails climb everything except sheer walls. Ground that is too steep is striped near your snail,
  and a puff shows when it cannot climb.
- Far smoother movement: no more getting stuck, trembling, or spinning after your turn.
- Point the stick and your snail turns and crawls that way.
- Bigger maps. Snails start further apart, in open spots, facing somewhere they
  can see.
- Highlands rebuilt with terraces, ramps and open starting spots.
- Caverns opened up: wide ramps and chambers under the sky.

### Weapons and matches

- Direct hits count: three Pebble Toss hits beat a fresh snail, and its blast
  is wider. Conker Splitter also hurts on its
  first impact.
- Scouting Mist now does something: see rivals' ammo and research plans on your phone.
- New weapons and hazards, including the Boom Radish: plant it, then run.
- Mines and beetles act in the same turn, with countdowns anyone can read.
- Shell Bash and other shoves always clear a nearby ledge, without launching snails across the map.
- Sudden death starts at round 9, sooner with more teams, and turns are 30 s from five teams up.
- A random team goes first, and computer players fight for the hill in King of the Hill.
- The first turn waits until every screen has loaded.
- Computer players miss like people do: closer with each shot.

### On the TV

- A camera director: turn intros, shots followed to their landing, reactions, slow-motion replays
  and a hero shot for the winner.
- New snails, hats, scenery, lighting, explosions, sounds, voices and music.
- Quicker turns with four or more teams: about three seconds from one player to the next.
- Each team's card shows what it is researching. Team colours stay clear through every shell upgrade.

### Playing

- Title screen, and solo play against the computer with keyboard, mouse or gamepad.
- Solo trials, a daily challenge, achievements and hats to unlock.
- Six players, on every screen from the lobby to the awards.
- New players are coached through their first two turns, one step at a time, on the real controls,
  and a How to play card is always at hand.
- The phone lobby asks you to turn your phone sideways, where the game plays best, and uses the
  whole screen when you do.
- Phones suggest research when you have none running.
- One tap for a rematch, and phones always come back to a clean lobby after a match.

### Performance

- Medium quality draws less than half as much each frame and looks almost the same.
- Slopes and cliffs no longer show dark dashes.
- A rematch starts with less stutter, and big explosions are lighter to draw.
- Graphics adapt to the machine, with a Quality setting (P on the TV) and a speed display (F3).
- Much faster map loading and rematches, with a proper loading screen.

## [0.1.0] - Unreleased

First playable release.

### Added

- Turn-based snail artillery for 2 or more teams on destructible 3D terrain: crawl, jump, aim,
  pick a weapon and fire, with wind that changes every turn, fall damage and drowning.
- Play from your phone: scan the QR code on the host screen with any phone on the same Wi-Fi, no
  app install. Reconnect after a dropped connection and rejoin your snail automatically.
- Phone controller with a 3D view of the battlefield, joystick movement, aim and power controls,
  weapon picker, turn timer, haptics and sound cues; hot-seat and one-phone-per-player modes.
- Big-screen host view with lobby, match settings, camera modes and a spectator view that works in
  any desktop browser.
- A stylised low-poly garden look: spiral-shelled snails with team colours and patterns, props,
  toon water, and explosion and projectile effects.
- A full base weapon set (Pebble Toss, Salt Shaker, Slime Grenade, Pebble Roller, Radula Missile,
  Spore Cloud, Shell Drill, Shell Bash, Slime Rope, Dew Bomb, Beetle Barrage, Snail Mail) plus
  crates and pickups and sudden death.
- Research and tech tree: earn calcium, unlock weapons, armour and mobility, and race to the
  capstones.
- CPU players with several difficulties and personalities to fill empty seats.
- Shells that show your upgrades and cracks as health drops, and a King of the Hill mode.
- Desktop app for Windows (installer), macOS (dmg) and Linux (AppImage) that hosts the game and
  the TV view in one step.
- Tutorial overlay and tuned default settings.
- Five map styles, picked in the lobby or at random: Island, Archipelago (separate islands,
  beaches, sea stacks and a rock arch), Highlands (tall peaks with tunnels and a snow cap),
  Caverns (a cliff-walled plateau hollowed by caves) and Canyon (winding gorges with ledges and
  rock bridges). Terrain shows grass, stone cliffs with rock layers, sand and snow by surface.
- Redesigned snails: a smooth, cute body with a face, and real spiral shells with whorls, a lip
  and patterns that follow the spiral.

### Notes

- Installers are unsigned, so Windows SmartScreen and macOS Gatekeeper warn on first launch. See
  `docs/troubleshooting.md`.
