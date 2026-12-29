# th00

`th00/index.html` is the public entry page for the Touhou-style canvas game. `../th00.html` only redirects here for old-link compatibility.

## Structure

- `assets/images/`: sprite sheets and image assets.
- [Chinese typeface](assets/fonts/README.md) shared by the controls and the campaign canvas. Refresh the subset when adding new characters.
- `assets/sounds/`: audio effects.
- `css/`: page and game styling.
- `js/core/`: shared configuration, input state, utilities, runtime mob logic, texture rendering, scene rendering, game state, and the main game loop.
- `js/patterns/`: data-driven templates for bullets, danmaku generators, mobs, stages, textures, and reusable trajectories.
- `js/systems/`: non-UI gameplay systems such as autoplay AI and break-effect lifecycle/rendering.
- `js/ui/`: DOM controls, theme handling, effects, and audio playback.

`js/core/config.js` owns shared runtime configuration, including asset paths, mode mappings, gameplay constants, and the mutable input state consumed by the game loop.

## Module Entry

The game now loads through a single ES module entry:

1. `js/main.js`

`index.html` still exposes a few `window.*` UI handlers for inline button actions, but gameplay code uses explicit imports and exports internally.

## Spell Cards

Choose **Spell Cards** on the campaign title screen to browse all 22 spells, including midboss spells. Each spell has four consecutive entries from Easy through Lunatic. Use ←/→ to switch stages and ↑/↓ to select an entry. Hold ↑/↓ to scroll. Press Z or Enter to choose your team, then confirm to start. You can also click a stage tab, scroll with the mouse wheel and click a row. Esc or X returns to the previous screen.

Selecting a card starts the stage's boss theme from the beginning. Music keeps playing on the result screen. Retrying there keeps the current beat, and retrying from the pause menu resumes from the paused position. Returning to the list restores the title theme.

An attempt starts at full power with no extra lives or bombs. A hit ends the attempt for the whole team. Retry the same card or return to its list from the result screen or the pause menu. Completed manual attempts are saved by card and difficulty in `astral.cards`. Autoplay and observer runs are excluded. The campaign high score and spell history are separate.

## Music Room

Press Z to open the campaign title, then choose Music Room. The track list and notes come from `assets/music/astral/cues.json`. Use ↑/↓ to select, Z or Enter to play, Space to pause, ←/→ to seek five seconds, −/+ to change volume, and L to toggle single-track repeat. Click a track or drag either slider with the mouse. X or Esc returns to the title.

Track 16, ZUN’s **Player's Score**, uses the same recording as the practice modes. It loops on the Game Over screen. Continue resumes the stage or boss theme at the point of the last miss.

## Autoplay

The campaign and the eight practice modes share `js/systems/route.js`. It evaluates turns over 22 ticks and checks another 10 ticks for room to stop. Each mode predicts its own projectiles and targets. Campaign collection, paired focus switching and co-op positioning live in `js/campaign/autoplay.js`. Bombs and special abilities remain manual.

The device diagram follows the selected input. In co-op it shows 1P on the keyboard and 2P on the mouse. In autoplay, each keyboard lights up from the pilot's current movement, focus and fire commands. The controller button is available when the browser reports a connected gamepad.

## Musical timing

The campaign schedules waves against the sections in `assets/music/astral/cues.json`. In `js/campaign/formations.js`, each time marks the release of a volley. The enemy enters two beats earlier and holds through the release. In stage VI, `js/campaign/choir.js` assigns a whole phrase to two or three singers. Clearing a volley during its warning also cancels its response.

`js/campaign/rhythm.js` measures accents every half beat when a track decodes. They shape the lighting and spell effects. Enemy paths, projectile timing and collisions use the same authored beats with or without audio.

At takeoff, `js/campaign/takeoff.js` briefly follows a landmark projected by the moving camera. If it leaves the shot, incoming flights use the edge of the frame. Fairies become tangible at 80% scale and reach their firing positions on the same beat at every camera angle. Direct warnings travel with the shooter. Destroying it interrupts a charge and leaves projectiles already in flight intact.

| Stage | What to watch during the approach |
| --- | --- |
| I | Blue fairies disturb the reflection as they lift off the lily pads. Look for the next flight along the banks, above the trees or against the moon. |
| II | Outer guards fly in from the sides as the centre dives through the canopy. Watch the white rays curl and split into colour as the camera accelerates through the chorus. |
| III | Sentries descend from above. When the camera looks down, the rear guard climbs into view. Time stops for a beat at the end of the pendulum swing. |
| IV | The lanterns weave across the bridge. Follow the unlit lantern and watch the next thread cross back through the weave. |
| V | Shots bend around the black hole. Watch the short and long orbits release on different beats. |
| VI | Choose **Finale** in Practice. Pass between the white capitals, follow the crescent and track the two familiars through the camera roll. The twelve stones then play in opposing pairs. Follow the gap as each orbit peels away from the eclipse. |

Stage VI goes directly from the midboss to the final dialogue on defeat or timeout. During gameplay, `js/campaign/music.js` uses the cue sheet's `editBars` to bring eight bars of the climax forward and splice in the outro after the midboss. Music Room plays the full recording.

Player spell declarations use the caster and focus state at activation. The Canvas portrait, particles and title in `js/campaign/player-cutin.js` draw over the battle HUD and bullets. A simultaneous boss spell title stays docked above the fight.

`js/campaign/bomb.js` owns the timing and range of player spells. Perfect Freeze stops bullets immediately, then fractures the ice outward from the player and sends shards back at enemies. Icicle Fall freezes new shots along the paths of the falling ice and close to the caster. Daiyousei's expanding sanctuary clears shots before either player's collision check. Its lights launch homing shots from the moving edge. Boss damage and score are awarded on impact, within the phase in which the spell was cast.

`frost.js` draws a shared ice surface around nearby bullets. `bomb-effects.js` draws the flight paths and impacts. Shots sharing an origin can share a shatter effect. Every cancelled bullet still yields its own point star.

Each stage has a signature spell that waits for its musical pickup even when the previous phase ended mid-bar. Use **Spell Cards** to try these patterns on their own.

| Stage | Spell | What to watch |
| --- | --- | --- |
| I | 拾星提灯 | Draw the central lamp aside. The dew falls from the middle outwards. |
| II | 无尽回廊的倒影 | Watch the white rays reach the mirror and follow the missing colour. |
| III | 十二宫的岁差 | Enter the missing sector of the clock. Sidestep the red hand at the bottom of the swing. |
| IV | 银河的经线 | Follow the eye between the two gold stars as the cloth changes direction. |
| V | 贝利珠 | Place the shadow, pass through the pearls and leave the marked column. |
| VI | 万象星殿的谐律 | Watch the white corner stars to read the turn. All twelve edges stay intact as the cube descends. The two aisles play the counterpoint. |

`js/campaign/spatial.js` projects each point of the ribbon, solar limb and temple into the bullet field. Depth scales the sprite and collision radius together. Fine connectors are visual guides. Only the individual bullets deal damage.

## Checks

Run the headless checks from the repository root.

```sh
node --experimental-default-type=module th00/tests/music-room.mjs
node --experimental-default-type=module th00/tests/choreography.mjs
node --experimental-default-type=module th00/tests/spatial.mjs
node --experimental-default-type=module th00/tests/tower.mjs
node --experimental-default-type=module th00/tests/slingshot.mjs
node --experimental-default-type=module th00/tests/orrery.mjs
node --experimental-default-type=module th00/tests/bomb-effects.mjs
node --experimental-default-type=module th00/tests/frost.mjs
node --experimental-default-type=module th00/tests/spell-cards.mjs
node --experimental-default-type=module th00/tests/danmaku.mjs
node --experimental-default-type=module th00/tests/progression.mjs
node --experimental-default-type=module th00/tests/autoplay.mjs
node --experimental-default-type=module th00/tests/campaign-input.mjs
node --experimental-default-type=module th00/tests/practice-ai.mjs
node --experimental-default-type=module th00/tests/typography.mjs
```
