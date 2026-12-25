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

The source links point to the supplied files at their repository revision. [Cirno.png][ice] credits LochSnesMonster for the Touhou 16 extraction. The project identifies [enemy.png][enemies] as a Touhou 17 enemy sheet. Both games are by Team Shanghai Alice. No upstream extraction URLs were supplied. Newly drawn art and locally generated metadata have no external source URL.

[ice]: https://github.com/bzy-nya/bzy-nya.github.io/blob/ad6ca1f7c1fa8ee7a040f46a03f11bb57f3b3257/th00/assets/images/Cirno.png
[enemies]: https://github.com/bzy-nya/bzy-nya.github.io/blob/ad6ca1f7c1fa8ee7a040f46a03f11bb57f3b3257/th00/assets/images/enemy.png

## Frame maps

Coordinates start at the top left. The pivot (`cx`, `cy`) is measured from the frame's own top-left corner. The four project atlases have transparent gutters between frames.

| File | Frames | Use |
| --- | ---: | --- |
| [bullets.json](bullets.json) | 200 | Directional shots face up. Use `type.color`, such as `rice.red`, `starL.yellow` or `spawn.cyan`. Play `cancel` once. |
| [items.json](items.json) | 18 | Pair each pickup with `arrow.<id>`. The F pickup is `fullPower` and the cancel pickup is `star`. |
| [pickups.json](pickups.json) | 6 | Overrides `power`, `powerBig`, `point` and their arrows in the item atlas. The large P uses its native 32 px cell. |
| [hud.json](hud.json) | 70 | The `life.3`, `life.4`, `life.5` and matching `bomb.*` sequences run from empty to full. Index by piece count. The `partial` frame is half full. Tile the 16 px `bossHP.empty`, `fill` and `spell` strips between `left` and `right`, then overlay `marker` at a phase boundary. |
| [effects.json](effects.json) | 31 | Loop `option.cirno` and `option.daiyousei`. Play `enemyDeath` and `graze` once. Rotate `bossCircle` and `focusRing` about their pivots at runtime. Draw `hitbox` separately. Repeat `spellOverlay` on both axes. |

## Battle sprites and in-game artwork

The six original [pixel sheets](sprites/pixel/) use the campaign portraits as costume references. Each sheet contains eight frames per row at 48 × 48 pixels. [sprites.json](sprites/sprites.json) maps the idle, leaning, travelling and casting poses. Each direction has its own poses to keep hands and costume details on the same side. The older 64 × 64 sheets remain available for comparison.

The [stage four scene](../../../js/campaign/scene3/stages/s4.js) builds the magpies from geometry and articulates each wing in two sections in the vertex shader.
