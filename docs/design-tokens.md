# Design tokens

Colours, sizes, layers and times are variables in `site/css/tokens.css`. New CSS uses a variable, not a number.

The site is light: white panels on a light grey page under a header in the same green, darker. Text is at least 4.5:1 on its background; borders of fields, chart lines and icons are at least 3:1.

| What | Variables |
|---|---|
| Background and text | `--bg`, `--surface`, `--raised`, `--backdrop`, `--ink`, `--ink-soft`, `--muted` |
| Lines and fields | `--line`, `--grid`, `--field`, `--field-border`, `--track`, `--control-h` |
| Action | `--accent`, `--accent-soft`, `--accent-faint`; text on a fill `--on-accent` |
| Attention | `--mark`, `--mark-soft` |
| Header | `--brand-*` |
| Data | cost parts `--seg-*`, fuels `--f-*`, cars on charts `--c1`…`--c12`, the best value `--good`, a wrong one `--bad`, a quiet bar `--bar` |
| Radii | `--r-xs` marks, `--r-sm`, `--r-md` buttons and fields, `--r-lg` panels, `--r-xl` cards, `--r-pill` |
| Font sizes | `--fs-2xs` (12px, the smallest) … `--fs-base` (16px) … `--fs-5xl` |
| Touch targets | `--tap-lg` main controls, `--tap-md` ordinary, `--tap-sm` small ones that stand apart |
| Layers | `--z-*`, listed from the bottom up |
| Shadows, focus, motion | `--shadow-pop`, `--shadow-modal`, `--focus-ring`, `--time-fast` |

**What a colour means.** One colour has one meaning, and most of the page is neutral.

| Colour | Means | Never |
|---|---|---|
| Neutral greys, near-black | background, text, numbers, icons of headings, the chosen option | |
| Sage `--accent` | can be pressed | text or icons that do nothing |
| Clay `--mark` | look here: a changed setting, a warning, the tour | a button |
| Green `--good` | the cheapest, the best value | decoration |
| Red `--bad` | a wrong number, erasing | decoration |
| Green to red silhouettes | the cost of the car among all cars | |
| Warm and cool cost parts | paid from the pocket and not seen | |
| Cool and warm fuels | with a battery and without | |
| `--c1`…`--c12` | nothing, only tell cars and tags apart; so no green and no red | |

Colour is never the only sign: there is always a word, a number or a weight next to it.

**Buttons** come in three looks: outlined `.btn`, solid green for the one main action of a screen (`.btn.primary` and the like), a text link `.linkb`. A new button takes one of them.

**Screen widths** in `@media` cannot be variables. The two that matter are 699px (phone) and 899px (the filters are a sheet); the full list is at the top of `tokens.css`.

`tests/styles.test.js` keeps every font size a token of at least 12px.
