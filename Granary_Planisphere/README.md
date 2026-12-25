# Granary Planisphere (G1687)

A self-contained 2D Canvas puzzle-platform game. It uses procedural Canvas graphics and synthesized Web Audio; no packages, external assets, backend, or build step are required.

## Run locally

- **Open directly:** open `index.html` in a modern desktop browser.
- **Serve locally:** from this folder, run `py -m http.server 8000` in PowerShell, then open <http://localhost:8000>. If the Python launcher is unavailable, use `python -m http.server 8000`.

Progress and settings are saved in the browser's local storage. A `file:` launch and a local-server launch use separate browser storage origins. Audio may begin after the first interaction, depending on browser autoplay policy.

## Play

Align the wheels to the marked symbols for every constellation in the level. Wait for the reveal and portal activation, then guide the astrolabe into the glowing portal. Correct alignment alone does not complete a level.

- **Level 1 — Celestial Awakening:** tutorial puzzle; hopper hazards begin cycling after the constellation reveal.
- **Level 2 — Twin Sky Chambers:** align both split-lane constellations before the timer expires. Hoppers are active and periodic EMP pulses lock the most recently used wheel temporarily.

An active hopper hit costs a life. Losing all lives or running out of time ends the run. Level 2 unlocks after completing Level 1; completed progress is retained for replay.

## Controls

| Action | Controls |
| --- | --- |
| Select a star wheel | Click it, `Tab` / `Shift+Tab`, or `1`–`6` |
| Rotate selected wheel | `A` / `D`, `Left` / `Right Arrow`, or `Q` / `E`; mouse wheel or right-click also steps it |
| Move the astrolabe | `W` / `S` or `Up` / `Down` for vertical movement; `J` / `L` for left / right |
| Pulse | `Space` |
| Pause / resume | HUD button, `P`, or `Escape` |
| Mute / unmute | HUD button or `M`; adjust music and effects separately in Settings |
| Cycle stages | `[` / `]` when available |
| Toggle diagnostics | Backquote (`) |

