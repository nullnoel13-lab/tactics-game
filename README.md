# Emberfall Tactics

[![make.fun](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/nullnoel13-lab/tactics-game/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/nullnoel13-lab/tactics-game/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)


[![License: MIT](https://img.shields.io/github/license/nullnoel13-lab/tactics-game)](LICENSE)
[![GitHub stars](https://img.shields.io/github/stars/nullnoel13-lab/tactics-game)](https://github.com/nullnoel13-lab/tactics-game/stargazers)
[![Last commit](https://img.shields.io/github/last-commit/nullnoel13-lab/tactics-game)](https://github.com/nullnoel13-lab/tactics-game/commits)

A complete, original turn-based tactics campaign that plays offline in a desktop
browser. Command five heroes across three hand-built grid maps, rout the raiders,
hold the Ashen Ford, and break the Ember Warden on his throne.

Built for the make.fun bounty
[Make the best turn-based tactics game](https://make.fun/c/best-turn-based-tactics-game-20261213-1600).

![Emberfall Tactics in battle](screenshots/2-play.jpg)

## Play

```sh
node serve.ts        # then open http://localhost:8080
```

No build step, no dependencies, no network requests, no assets — every tile,
unit, particle and sound is drawn or synthesised by `game/src/main.js`.

## The game

- **Five heroes, five jobs** — Bram the Knight holds the line, Kael the Lancer
  charges (+3 damage after moving 4+ tiles), Sella the Archer shoots 2–3 tiles,
  Mira the Mage splashes neighbouring foes, and Noor the Cleric heals.
- **Six enemy kinds** — raiders, crossbows, hexers, brutes, and the Ember
  Warden boss, each with its own range and temperament.
- **Terrain that matters** — forest (+2 DEF, +15% avoid), hills (+1 ATK),
  forts (+3 DEF, heal 3/turn), rivers and walls that force you through
  bridges and gates, exposed roads.
- **Real tactics** — movement ranges by Dijkstra over terrain costs, attack
  ranges with minimums, a combat forecast (damage / hit / crit / counter)
  before you commit, counterattacks, undo-move, and a danger overlay (`G`)
  washing every tile the enemy can strike next turn.
- **A scoring AI** — every foe evaluates every reachable tile against every
  target it could hit: damage, kills, soft targets (your cleric first),
  expected counter damage, cover, and distance. With no good shot it advances
  into cover instead of wandering.
- **A campaign that ends** — three chapters with reinforcements, XP and
  level-ups that carry between maps, partial healing between chapters, a
  victory/defeat screen with score and campaign rank, chapter retry, and a
  HARD difficulty toggle.
- **Mouse and keyboard** — click or arrows/WASD + Enter; `Tab` cycles heroes,
  `E` ends the turn, `U` undoes a move, `G` toggles danger, `H` help,
  `R` retry chapter, `M` mute. Procedural WebAudio sound, mutable.

## Layout

| Path | What |
| --- | --- |
| `main.ts` | Node 22 entry point: copies `game/` + `screenshots/` to `/output` and writes `dossier.json` |
| `vendor/makefun-game.ts` | Vendored make.fun library, copied from the kit unchanged |
| `game/index.html` | The page a browser opens |
| `game/src/main.js` | The whole game: data, rules, AI, input, canvas art, sound |
| `serve.ts` | Tiny static server for local play (`node serve.ts`) |
| `screenshots/` | Real renders of the game (`?shot=start\|play\|battle\|end`) |
| `shots.json` | The screenshot scenes and their URLs |

Screenshot scenes stage real states of the real rules — a selected hero with
move range and forecast, a mid-battle danger overlay, the victory screen — so
the images are renders of this code, not mock-ups. Try
`http://localhost:8080/?shot=battle` after `node serve.ts`.

## License

MIT — see [LICENSE](LICENSE).
