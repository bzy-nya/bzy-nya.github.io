# Astral sprite atlases

The four project atlases contain 319 frames at native game resolution. An additional user-supplied sheet provides replacements for six item frames. Most artwork was drawn for this project with Python, Pillow and NumPy.

## Artwork sources

| File | Origin | Source and treatment |
| --- | --- | --- |
| [bullets.png](bullets.png) | New artwork and adapted glows | All 168 projectiles and 16 `cancel.*` frames are new. Each of the 16 `spawn.*` flashes uses the same 32×32 glow at (0, 1803) in [enemy.png][enemies], recolored with a soft radial halo. |
| [items.png](items.png) | New artwork | Nine pickups and nine matching off-screen arrows. The letters, 点 glyph and star shapes were drawn pixel by pixel. |
| [th17-bullets-items.png](th17-bullets-items.png) | User-supplied Touhou 17 sheet | Unmodified 552 × 1553 PNG, credited on the sheet to LochSnesMonster. Only the small P, large P, 点 and their off-screen arrows are used. |
| [hud.png](hud.png) | New artwork and typesetting | Hand-drawn score digits, punctuation, star fills, bar pieces and ornaments. Labels and banners use Hoefler Text Black Italic, the timer uses DIN Alternate Bold and the Enemy marker uses Charter Bold Italic. All were rasterized from local macOS fonts. |
| [effects.png](effects.png) | Original supplied crystals and new artwork | `option.cirno.0` through `.3` are 16×16 crops from [Cirno.png][ice] at y = 153 and x = 74, 90, 106, 122. The other 27 frames are new, including the green leaf option, custom seal glyphs and seamless snowflake pattern. |
| [boss-seals.svg](boss-seals.svg) | Original vector artwork | Six 512 × 512 cells in stage order, three across. Seven tapered strokes form the star. SVG gradients and a band of short cuts shade its rim. [boss-seals.js](../../../js/campaign/boss-seals.js) gives the rim a bevel and rotates two inclined bands around it. All three share a depth buffer and a moving highlight. The same SVG spins flat if WebGL2 is unavailable. |

The source links point to the supplied files at their repository revision. [Cirno.png][ice] credits LochSnesMonster for the Touhou 16 extraction. The project identifies [enemy.png][enemies] as a Touhou 17 enemy sheet. Both games are by Team Shanghai Alice. No upstream extraction URLs were supplied. Newly drawn art and locally generated metadata have no external source URL.

[ice]: https://github.com/bzy-nya/bzy-nya.github.io/blob/ad6ca1f7c1fa8ee7a040f46a03f11bb57f3b3257/th00/assets/images/Cirno.png
[enemies]: https://github.com/bzy-nya/bzy-nya.github.io/blob/ad6ca1f7c1fa8ee7a040f46a03f11bb57f3b3257/th00/assets/images/enemy.png

## Dialogue and spell portraits

Cirno and Daiyousei share the transparent 1254 × 1254 sheet `portraits/folio-a.webp`. Ruri uses the left side of `folio-b.webp` with her original pen and eye layers in `portrait-ink.js` and `portrait-eyes.js`. The loader no longer requests sheets C or D.

Ruriko, Souma, Akane, Yura and Sorane each have an independent transparent 887 × 1774 painting in `portraits/<id>-dialogue.webp`. ImageGen drew the bases from the game's character descriptions and player art reference. The base colours were grouped around each character's hair, cloth and trim swatches before WebP encoding. The source paintings include the open eyes and their intersections with the hair and monocle.

`js/campaign/portraits.js` applies the individual ink, hatching and colour passes in `portrait-brush.js` once. Each M in the pen paths starts a new stroke. `portrait-pen.js` tapers those strokes, varies pressure along the curve and adds light return strokes. Its outline pass follows the base alpha, including the spaces between locks and ribbons. The per-character seeds keep these marks in place across loads.

`portrait-moods.js` supplies the gaze anchors and small expression changes in the same coordinates. Dialogue, spell selection and declarations all use the same registered artwork. Export the canvases in `A.portraits[id]` for the finished art. `player-cutin.js` animates the two player portraits for spell declarations.

## Frame maps

Coordinates start at the top left. The pivot (`cx`, `cy`) is measured from the frame's own top-left corner. The four project atlases have transparent gutters between frames.

| File | Frames | Use |
| --- | ---: | --- |
| [bullets.json](bullets.json) | 200 | Directional shots face up. Use `type.color`, such as `rice.red`, `starL.yellow` or `spawn.cyan`. Play `cancel` once. |
| [items.json](items.json) | 18 | Pair each pickup with `arrow.<id>`. The F pickup is `fullPower` and the cancel pickup is `star`. |
| [pickups.json](pickups.json) | 6 | Overrides `power`, `powerBig`, `point` and their arrows in the item atlas. The large P uses its native 32 px cell. |
| [hud.json](hud.json) | 70 | The `life.3`, `life.4`, `life.5` and matching `bomb.*` sequences run from empty to full. Index by piece count. The `partial` frame is half full. Tile the 16 px `bossHP.empty`, `fill` and `spell` strips between `left` and `right`, then overlay `marker` at a phase boundary. |
| [effects.json](effects.json) | 31 | Loop `option.cirno` and `option.daiyousei`. Play `enemyDeath` and `graze` once. Rotate `focusRing` about its pivot at runtime. Draw `hitbox` separately. Repeat `spellOverlay` on both axes. The campaign now uses the SVG in place of `bossCircle` and `bossAura`. |

## Battle sprites and in-game artwork

The six [boss pixel sheets](sprites/pixel/) use the campaign portraits for costume designs and the player-supplied Touhou 17 boss sheet for pose and pixel style reference. Imagegen provided the key art. The final frames use character-specific palettes, pixel-drawn faces with two black pixels per visible eye, and separately animated costume details. Each sheet has eight rows of eight 96 × 96 cells. [sprites.json](sprites/sprites.json) maps the idle, leaning, travelling and casting poses. Both directions keep props in the same hand. The game draws each cell at its native size on the canvas.

The [stage four scene](../../../js/campaign/scene3/stages/s4.js) builds the magpies from geometry and articulates each wing in two sections in the vertex shader.
