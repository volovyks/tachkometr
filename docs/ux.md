# How TachkoMetr behaves: UX rules

These rules describe how the site responds to what a person does. A new button, dialog or message must behave the same way as the existing ones. If a rule gets in the way, change it here first, then the code.

Interface texts are quoted in Ukrainian, exactly as the site shows them, with an English gloss where it helps.

## 1. Button and action texts

- A button starts with a verb: «Скинути» (Reset), «Копіювати» (Copy), «Показати ще 30» (Show 30 more), «Додати ще авто» (Add another car), «Перейти до Каталогу» (Go to Catalog).
- A reset button says what it resets: «Скинути фільтри», «Скинути пошук», «Скинути фільтри й пошук» (the `resetLabel()` function). A bare «Скинути» only where the context is obvious (the filter sheet).
- Tab names in text are capitalised and in quotes: «Каталог», «Порівняння», «Налаштування».
- The → arrow only on actions that lead somewhere else: «Детальніше про розрахунок →», «Далі →». An action that happens in place has no arrow.
- An error says what happened and offers one action to fix it: «Не вдалося завантажити таблицю авто… Спробувати ще раз» (Could not load the car table… Try again).

## 2. Response to a press

- An action that happens in place (copying, «Поділитися» (Share), «Скинути все» (Reset all)) answers on the button itself: «✓ Скопійовано», «✓ Скинуто». The answer is in the past tense, with ✓, stays for `FEEDBACK_MS` (2.5 s), then the normal label returns. A repeated press briefly flashes «…», so it is visible that it worked again.
- Use `confirmPress(button, labelElement, text)`: it also passes the same words to a screen reader through `say()`.
- An action that changes data on screen (a filter, years, mileage, currency) answers with the change itself: the numbers are recalculated at once, with no "Apply" and no "Save". Everything is saved in the browser automatically.

## 3. Actions that are hard to undo

- Removing a lot at once (for example «Скинути все») takes two presses: the first turns the button into «Точно? Натисніть ще раз» (Sure? Press again) for 4 s, the second does it.
- An action on one car (removing it from the comparison) is not confirmed: it is just as easy to add back from its card.
- There are no pop-up bars at the bottom of the screen: no "Undo", no "New version", no offer to install the app.
- `confirm()` and `alert()` are not used: they block the page and look foreign.

## 4. Dialogs and layers

| Layer | Close | Tap outside | "Back" on a phone |
|---|---|---|---|
| Car card (`dialog`) | ✕, Esc | only closes | closes |
| Filter sheet (screen without the side panel, narrower than 900px) | «Показати N», Esc | only closes | closes |
| "?" hint | tap again, Esc, scroll | closes and passes through | — |
| "How we calculate" on a phone (a separate screen) | «‹ Налаштування» in the header (from the card, «‹ До авто»), tap on the «Налаштування» tab | — | closes; opened from the card, returns to the card |
| First-visit tour | «Пропустити» (Skip), Esc | nothing | — |

- A modal layer (card, sheet) swallows a tap outside itself: the tap only closes the layer and does not open what is underneath. The "?" hint is not modal, so a tap outside it passes through.
- A layer that covers the whole screen on a phone adds a history step (`history.pushState`), so "Back" closes it, not the site. Closing it another way removes that step.
- After closing, focus returns to the button or row that opened the layer.

## 5. Scrolling and motion

- Each tab remembers where you were (`tabY` in `setTab`), after "Back" too. Pressing the tab you are already on takes you to its top.
- "Back" that closes a layer does not move the page (`history.scrollRestoration = "manual"`).
- Smooth scrolling only through `glide()`, animations only inside `@media (prefers-reduced-motion:no-preference)`. Transitions last 0.15–0.25 s.
- After picking from «Схожі авто» (Similar cars) the card goes back to the top, so the new name and price are visible.

## 6. Loading and empty states

- While the cars load, every tab that needs them shows grey placeholder rows (`.skel`), not empty panels and disabled buttons. The `booting` class on `body` is removed when the data is ready.
- If loading failed, every such tab shows the same message with a «Спробувати ще раз» (Try again) button (the `loadfail` class).
- An empty state explains why it is empty and offers one action: «Немає авто за запитом… [Скинути пошук]», «Тут порожньо… [Перейти до Каталогу]».

## 7. Addresses and history

- Every tab choice is a history step (`#browse`, `#compare`, `#settings`), so "Back" on a phone returns to the previous tab, and from the first one leaves the site. The tour switches tabs without new steps.
- The car card and the filter sheet add a step, so "Back" closes them.
- Shared links: `#car=<id>` opens a version, `#compare=<id>,<id>` shows a selection, the old `#my=<id>~<thousand km>` (the former "My car") opens the card of that version, `#how-<section>` opens the explanation in «Налаштування». «Поділитися» in the card leads to the model page `auto/<model>/?car=<id>`, and its buttons lead back into the app at `#car=<id>`.
- The marks `?s=share` (selection), `?s=car` (car), `?s=my` (old "My car" links), `?s=page` (model page) only count the visit from the link and disappear from the address at once.
- Someone who came from such a link (including `#how-…` from a model page or the ranking) first sees what they were sent: the first-visit tour and the "we moved" message are not shown then.

## 7a. Entry flows: what a person sees first

Each way into the site has one expected first screen. `tests/ui/onboarding.spec.js` checks every row (numbers match the tests); run it alone with `npm run test:entry`.

| # | How they arrive | First screen | First-visit hints («Вітаємо…») |
|---|---|---|---|
| 1 | Plain address, first visit | «Каталог» | yes, 350 ms after the cars load |
| 2 | Plain address, returning | the tab they left last | no |
| 3 | Any address, the comparison already has cars | as the address says | never: marked as seen |
| 4 | `#compare` or `#settings`, first visit (manifest shortcuts, the ranking's «Порівняння») | that tab | yes, on that tab |
| 5 | A car: `?s=car#car=<id>` (sent from the app), `#car=<id>` (model page, ranking), old `?s=my#my=<id>~<km>` | the car card over «Каталог»; the `?s=` mark leaves the address | not now; on the next visit if the comparison is still empty. Closing the card leaves `#browse` |
| 6 | A selection: `?s=share#compare=<id>,<id>` | «Порівняння» with exactly those cars, address `#compare` | never (the comparison now has cars, rule 3) |
| 7 | A selection while the visitor has a different list of their own | the sent cars are shown; above them «Це надіслана вам підбірка. Повернути мій список (N авто)» brings the own list back. The offer stays (after a reload too) until the shown list is changed: then it is their own list | — |
| 8 | `#how-<section>` (model pages, the ranking) | «Як ми рахуємо» at that section, in «Налаштування» | not now. Back closes it and leaves `#settings` |
| 9 | A link to a car or selection no longer in the catalog, or an unknown address | «Каталог», address `#browse` | as on a plain visit |
| 10 | A link opened in a tab where the hints are showing | the link wins: the hints close, the car opens | closed, marked as seen |
| 11 | The installed app (`start_url` `./`) | as a plain visit; storage is the browser's, so on iPhone the app starts fresh | as a plain visit; no install button |
| 12 | Installing | only the «Встановити застосунок» button next to the logo: on Android/desktop Chrome and Edge when the browser offers it, on iPhone/iPad and Firefox on Android always (it opens a how-to). Nothing pops up on its own, not after the hints either (section 3) | — |

The hints can always be started again from «Показати підказки» at the bottom of «Налаштування».

### What the hints do

Five steps along the real path, on the site's own controls; nothing in them is a mock-up:

| Step | What happens |
|---|---|
| 1, 2 | the car is typed into the real search (example: Passat, then Model Y), its card opens from the list, «Додати до порівняння» adds it and closes the card |
| 3 | «До порівняння» under the pinned cars opens the comparison |
| 4 | the two sums side by side and which car is cheaper |
| 5 | years or km per year are changed, and the tip shows both sums before and after («Ось різниця») |

- Each step is done either by pressing the lit-up control or with «Далі» (then the hints press it). In the search one can type a car of one's own instead of the example.
- The two examples are popular cars that swap places: at 15 thousand km a year the Passat is clearly cheaper, at 50 the Tesla is. A test checks that they still do, because prices change. The texts are computed, not written in advance.
- What the hints did themselves is taken back: the changed mileage and the search always, the example cars on «Пропустити», «Прибрати приклади» or a reload. What the person chose stays. When replayed, own cars, filters and settings come back as they were.
- The code (`TOUR` in `js/main.js`) only presses controls and watches the page; the controls know nothing about it. A renamed or moved control is caught by `tests/ui/tour.spec.js`.

## 8. Phone

- Mobile first: styles are written for the phone first (360 px), wider screens are added with `min-width`. The first thing visible on every screen is the cost of owning and the main action.
- The car card on a phone: first the cost per year and «Додати до порівняння» (Add to comparison), the version choice below them. «Покоління» (Generation) and «Модифікація» (Modification) are one row each with the current choice and the number of options; a tap expands the list. Then «Скільки коштує» (What it costs): two groups, «З кишені» (Out of pocket: fuel, servicing and repairs, insurance) and «Невидимі» (Hidden: depreciation, lost income, buying and selling), each with its own total. Then the specs. The name in the top bar appears only after the big title has scrolled away.
- The catalog on a phone: a model row is two lines (name and cost per year; years, body and fuel with the purchase price). The size word («Компактний»), the number of versions and the power are in the card; several fuels are shown only as coloured dots, as in the «Пальне» filter. The second line is not cut with «…». The whole row, price included, opens the card. On 360×780, 7 models are visible.
- «Додати до порівняння» in the card adds the car at once, turns into «✓ Додано до порівняння» for 0.8 s (`ADDED_MS`; the gold drains from the button, the ✓ jumps, the new words rise into place) and then closes the card: the choice is made, the needle in the logo swings, the counter on «Порівняння» jumps (on a phone the logo may be scrolled away) and the person is back where they opened the card. For a car already added the same button reads «Прибрати з порівняння» (Remove from comparison) and leaves the card open. The card has no button that leads to the comparison.
- ✕ at the right end of a row removes the car from the comparison, in the catalog and in the ranking; the card says the same in words, «Прибрати з порівняння» with ✕. The comparison has one sign everywhere, the scales: the tab, «Додати до порівняння», «До порівняння» and next to a model that has a car there (the only place without words, so it has a tooltip). It never removes anything. Not a star: it can be read as a favourite or a rating.
- Cars in the comparison are pinned at the top of the catalog in one panel with a gold edge (`.picked`): the title «У порівнянні» with their number, the cars, and as the last row the «До порівняння» button, which opens the «Порівняння» tab. The button appears once there are at least two. This block does not depend on the search or the filters: it is always there, and what they found follows under «Знайдені моделі» (Models found; «Усі моделі» (All models) without them).
- The «Ціна» (Price) filter sits under the search, outside the sheet, as one row that scrolls sideways (on screens wider than 899 px, where the filters are a column, above the «Фільтри» block). There is no separate "What to buy for my money" panel: the budget is this filter, and the default sort stays «Популярність» (Popularity). Filters picked in the sheet show under the search as chips with ✕: a tap removes the filter; the price is not there, because its chips are already in view, and the badge on «Фільтри» does not count it. In the sheet the label sits above the row and the chips wrap; only the brands scroll sideways.
- Write `:hover` inside `@media (hover: hover)`, otherwise on a touch screen the highlight sticks to the last pressed element.
- The comparison on a phone: «Володіння, років» (Years of ownership) and «Км на рік» (Km per year) are one row each with the label on the left. How to read the charts is behind "?", not a paragraph above the chart.
- «Профіль характеристик», «Скільки грошей забере авто» and «Детально про кожне авто» fold: a tap on the whole header row (except "?") expands or folds the section, a chevron on the right shows the state. An expanded section also has «Згорнути» (Fold) at the bottom: on a phone the chart is taller than the screen, and by then the header is out of view; after folding from the bottom the page brings the header back into view. At first all three are folded; whatever the person expanded or folded stays that way (`localStorage`, key `…-fold`). Folded, the money section shows a short summary, and expanded it shows the chart instead: the name and the total over the ownership period including the sale, from the cheapest, in a large font; the profile and «Детально» folded show only the header.
- There are deliberately no gestures (swipe down to close the card): everything closes with ✕, Esc or "Back".
- Touch targets are at least 36 px (chips) and 40 px (buttons, stars, toggles); the card ✕ and the sort menu are 44 px. Inputs and menus use a 16 px font, otherwise iOS zooms the page.
- Action buttons on a phone (Show more, Share, Reset all) are 44 px. Links in text and link buttons stay small to the eye but catch a touch 10 px around them (`::after`).
- The keyboard and the hiding address bar do not redraw the page: recalculation only on a width change.
- Number fields are `type="text"` with `inputmode` (`numeric` for whole numbers, `decimal` for fractions) and `data-num`: a comma and a dot both mean the decimal part, the number is shown with a comma. A tap selects the whole number, so a new one replaces it. An empty field does not zero the value, and after leaving the field the last number returns. A number 4+ times above the default (mileage over 100 thousand) is not blocked; «Перевірте кому» (Check the comma) is written under the field.
- Rare actions («Показати підказки» (Show hints), «Скинути все») on a phone are at the bottom of Settings. «Як ми рахуємо» is only one panel at the very bottom, with no separate button at the top.
- By default amounts are in hryvnias and per month. A choice of dollar, euro or «На рік» (Per year) is saved; whoever explicitly chose «На місяць» (Per month) or another currency earlier keeps it.
- «Ціни на пальне та електрику» (Fuel and electricity prices) in Settings are folded under the header at any width: only a summary row is visible («Ціни в Україні на …» or «Змінено цін: N»), a tap on the header expands the fields.
- Share on a phone opens the system menu; on a computer it copies the link.
  When the comparison has 2+ cars and the phone can share files, a 1080×1350 picture with the verdict goes along with the link; the link is then both in the text and in the clipboard, because Facebook and Instagram drop the text under a picture.
  There is no text verdict on the page (only on the picture and in the message); on a computer, above the ranking, «Завантажити картинку порівняння» (Download the comparison picture) saves the same 4:5 PNG and copies the link. A phone has no picture link: «Поділитися» already sends the picture, and 4:5 fits stories too.

## Before merging

1. A new button starts with a verb and, if it acts in place, answers through `confirmPress`.
2. A new layer closes with Esc, and on a phone with "Back" too; focus returns.
3. A new empty state has an explanation and one action.
4. A new animation or scroll is turned off for `prefers-reduced-motion`.
5. Checked on a phone (360–430 px, touch) and on a computer.

## Search in the Catalog

- The search row with the «Фільтри» button (and the price filter under it) stays pinned at the top while you scroll the list, at any width. From 900px it is a side panel that also stays in place.
