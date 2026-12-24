# Snails

**Slow. Slimy. Explosive.** A turn-based 3D artillery party game for one to six players, in the
spirit of Worms. The battle plays out on your TV, and everyone's phone is their controller.

![The Snails title screen with three players ready and a QR code to join](docs/images/title.jpg)

## Play

1. **Install.** Go to the [latest release](https://github.com/mpenn114/snails/releases/latest), scroll
   down to **Assets**, and download Snails for Windows (`.exe`), macOS (`.dmg`) or Linux
   (`.AppImage`). Open it on the computer connected to your TV.
2. **Allow it.** The app is not signed, so your computer may warn you the first time: on Windows,
   click **More info**, then **Run anyway**. If the firewall asks, allow access so that phones can join.
3. **Join.** Put the phones on the same Wi-Fi and scan the QR code. There is nothing to install on them.
4. **Go.** Pick a name and team, turn your phone sideways, tap Ready, and play.

No phones? Choose **Play on this computer** to take on computer players with a keyboard, mouse or
gamepad, or **Trials** for 24 solo puzzles and a daily challenge.

Something not working? See [troubleshooting](docs/troubleshooting.md).

## What's in it

![A snail starting its turn on the TV, on the Canyon map at sunset](docs/images/tv-match.jpg)

- **A snail's-eye view.** Aim from between your own eye stalks with a crosshair and a power meter.
- **Ground that breaks.** Every explosion reshapes the island, and the sea is always waiting.
- **Silly weapons.** Pebbles, conkers, boom radishes, beetle strikes, and a good old-fashioned Shell Bash.
- **Research.** Unlock weapons, tougher shells and better aim as the match goes on.
- **Computer players** at several levels, to fill empty seats or play alone.

|                            Your turn                             |                               Taking aim                                |
| :--------------------------------------------------------------: | :---------------------------------------------------------------------: |
| ![Phone controls for moving a snail](docs/images/phone-turn.jpg) | ![Aiming on the phone from the snail's eyes](docs/images/phone-aim.jpg) |

See the [changelog](CHANGELOG.md) for what is new.

## Development

You need Node 22 or newer and [pnpm](https://pnpm.io).

```sh
pnpm install
pnpm build && pnpm --filter @snails/server start   # the full game: http://localhost:3000/display/
pnpm dev                                           # live reload: http://localhost:5173/
pnpm check                                         # build, lint, types and tests, as CI runs them
```

With `pnpm dev`, phones that scan the QR code get the last **built** controller, so run `pnpm build`
after changing it.

| Folder                  | What it holds                                        |
| ----------------------- | ---------------------------------------------------- |
| `apps/server`           | Host: rooms, game sessions, WebSockets               |
| `apps/display`          | The TV view                                          |
| `apps/controller`       | The phone controller                                 |
| `apps/desktop`          | Desktop app and installers                           |
| `packages/core`         | Deterministic simulation: turns, terrain, ballistics |
| `packages/render`       | Shared Three.js rendering for the TV and phones      |
| `packages/protocol`     | Message schemas between server, TV and phones        |
| `packages/content-base` | Weapons, technologies and other game content         |
| `packages/ai`           | Computer players                                     |
| `e2e`                   | Whole simulated matches in real browsers             |

Design notes and technical documentation are in [docs](docs/README.md), including
[how releases are made](docs/development/release-process.md).
