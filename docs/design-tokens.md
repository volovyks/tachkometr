# Design tokens

All colours, radii, font sizes and the control height are variables at the top of `site/styles.css` (the `:root` block). In new CSS use the variable, not a number:

| What | Variables |
|---|---|
| Background, text, lines | `--bg`, `--surface`, `--ink`, `--muted`, `--line`, `--field`, `--field-border`, `--track` |
| Accent (gold) | `--accent`, `--accent-soft`, text on gold: `--on-accent` |
| Header | `--brand-bg`, `--brand-ink`, `--brand-strong`, `--brand-muted`, `--brand-gold` (= `--accent`), `--brand-line`, `--brand-outline`, `--brand-hover` |
| Best value in a comparison row | `--good` |
| Cost parts, fuels, cars on charts | `--seg-*`, `--f-*`, `--c1`…`--c12` |
| Radii | `--r-xs` 4px (small marks), `--r-sm` 6px, `--r-md` 8px (buttons and fields), `--r-lg` 10px (panels), `--r-xl` 14px (large cards), `--r-pill` |
| Font sizes | `--fs-3xs` .66 · `--fs-2xs` .72 · `--fs-xs` .78 · `--fs-sm` .85 · `--fs-md` .9 · `--fs-lg` .95 · `--fs-base` 1 · `--fs-xl` 1.1 · `--fs-2xl` 1.2 · `--fs-3xl` 1.35 · `--fs-4xl` 1.55 · `--fs-5xl` 2 (rem). There are no other rem sizes in the CSS |
| Shadows | `--shadow-pop` (hints, the filter sheet), `--shadow-modal` (car card, tour) |
| Height of fields and toggles | `--control-h` |
| Buttons | four looks: outlined `.btn`, light `.btn.primary`, gold (the main action of a screen: `.shareb`, `.cmpb`, `.tour-go`) and a text link (`.linkb` and relatives). A new button joins one of the lists at the top of the CSS instead of getting its own colours |
| Focus ring | `--focus-ring` (one for the whole site, set in `:focus-visible`) |

`tests/typography.test.js` checks that the CSS uses only these font sizes.
