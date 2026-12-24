# Design tokens

Colours, sizes, layers and times are variables in `site/css/tokens.css`. New CSS uses a variable, not a number.

The site is light: white panels on a light grey page under a dark header. Text is at least 4.5:1 on its background; borders of fields, chart lines and icons are at least 3:1.

| What | Variables |
|---|---|
| Background and text | `--bg`, `--surface`, `--raised`, `--backdrop`, `--ink`, `--ink-soft`, `--muted` |
| Lines and fields | `--line`, `--grid`, `--field`, `--field-border`, `--track`, `--control-h` |
| Gold | fills `--accent`, `--accent-soft`, `--accent-faint`, text on them `--on-accent`; gold text, icons and thin lines `--accent-ink` |
| Header and shared pictures, which are dark | `--brand-*` |
| Data | cost parts `--seg-*`, fuels `--f-*`, cars on charts `--c1`…`--c12`, the best value `--good`, a quiet bar `--bar` |
| Radii | `--r-xs` marks, `--r-sm`, `--r-md` buttons and fields, `--r-lg` panels, `--r-xl` cards, `--r-pill` |
| Font sizes | `--fs-2xs` (12px, the smallest) … `--fs-base` (16px) … `--fs-5xl` |
| Touch targets | `--tap-lg` main controls, `--tap-md` ordinary, `--tap-sm` small ones that stand apart |
| Layers | `--z-*`, listed from the bottom up |
| Shadows, focus, motion | `--shadow-pop`, `--shadow-modal`, `--focus-ring`, `--time-fast` |

**Buttons** come in four looks: outlined `.btn`, solid dark `.btn.primary`, gold for the one main action of a screen, a text link `.linkb`. A new button takes one of them.

**Screen widths** in `@media` cannot be variables. The two that matter are 699px (phone) and 899px (the filters are a sheet); the full list is at the top of `tokens.css`.

`tests/styles.test.js` keeps every font size a token of at least 12px.
