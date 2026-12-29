# How the site behaves

Rules for every button, dialog and message. If a rule gets in the way, change it here first, then the code. Interface texts are quoted as the site shows them.

## 1. Texts

- Short, in plain words, one thought per sentence. Say what the person gets, not how it works inside.
- A button starts with a verb: «Копіювати», «Показати ще 30». A reset says what it resets: «Скинути фільтри».
- Tabs in text are capitalised and quoted: «Каталог», «Порівняння», «Налаштування».
- An arrow → only on what leads somewhere else.
- An error says what happened and offers one action: «Не вдалося завантажити таблицю авто» and «Спробувати ще раз».

## 2. Answer to a press

- An action that stays in place answers on its button: «✓ Скопійовано». Use `confirmPress()` in `ui/feedback.ts`; it also tells screen readers.
- A choice that changes numbers is answered by the numbers. There is no «Застосувати» and no «Зберегти»: everything is saved at once.
- A press is seen at once: a button sinks a little, a row of a car also gets a soft tint, and only then the card opens (`pressThen()`).
- Nothing flashes on a press: the phone browser's own highlight is off in `tokens.css`, and `:hover` works only with a mouse.

## 3. What is hard to undo

- «Скинути все» takes two presses: «Точно? Натисніть ще раз».
- Removing one car is not confirmed: it is as easy to add back.
- No pop-up bars, no `alert()`, no `confirm()`.

## 4. Dialogs

| Layer | Closes with | Tap outside | Back |
|---|---|---|---|
| Car card | ✕, Esc | closes it, presses nothing below | closes |
| Filter sheet (up to 899px) | «Показати N», Esc | the same | closes |
| «?» note | a second tap, Esc, scroll | closes and passes through | — |
| «Як ми рахуємо» | «‹ Налаштування» or «‹ До авто», the «Налаштування» tab | — | closes; brings the card back if it was opened from there |
| Tour | «Пропустити», Esc | nothing | — |

- A layer over the whole screen is a step in the history (`ui/history-steps.ts`), so Back closes it and not the site.
- After closing, the focus returns to what opened the layer.
- No gestures: nothing closes only by a swipe.

## 5. Scrolling and motion

- Each tab keeps its place. A press on the open tab goes to its top.
- Smooth scrolling through `scrollStyle()`, animation only inside `@media (prefers-reduced-motion: no-preference)`.
- Under an open card the page stands still and keeps its place.
- `:hover` only inside `@media (hover: hover)`: on a touch screen it sticks to the last pressed element.

## 6. Loading and empty states

- While the cars load, a tab shows grey rows. If loading fails, every tab says the same and offers «Спробувати ще раз».
- A page opened during a deploy can get a mix of old and new files. It downloads them again and reloads once by itself (the first script in `index.html`); only if that does not help, it says so as above.
- An empty place says why it is empty and offers one action.

## 7. Addresses

- A tab is a history step. The tour switches tabs without steps.
- `#car=<id>` opens a version, `#compare=<id>,<id>` a comparison, `#how-<section>` a part of the explanation. «Поділитися» in the card gives the model page `auto/<model>/?car=<id>`.
- The marks `?s=share`, `?s=car`, `?s=my`, `?s=page` only count the visit and leave the address at once.

## Entry flows

What a person sees first. `tests/ui/onboarding.spec.ts` checks every row by its number: `npm run test:entry`.

| # | How they arrive | First screen | Tour |
|---|---|---|---|
| 1 | plain address, first visit | «Каталог» | yes |
| 2 | plain address, again | the tab they left | no |
| 3 | any address, cars already in the comparison | as the address says | never |
| 4 | `#compare` or `#settings`, first visit | that tab | yes, there |
| 5 | a link to a car | its card over «Каталог» | not now; next time, if the comparison is still empty |
| 6 | a link to a comparison | «Порівняння» with those cars | never |
| 7 | the same, with another list of their own | the sent cars and «Повернути мій список»; the offer stays until the shown list is changed | — |
| 8 | `#how-<section>` | that section | not now |
| 9 | a car that is gone, an unknown address | «Каталог» | as on a plain visit |
| 10 | a link while the tour is open | the link wins | closed, marked as seen |
| 11 | the installed app | as on a plain visit | as on a plain visit |
| 12 | installing | only the «Встановити застосунок» button, where the browser allows it | — |

## The tour

Two cars are found, added and compared with the site's own controls, then years or mileage are changed to show the difference.

- A step is done by a press on the lit control or with «Далі».
- The two example cars swap places when the mileage grows; a test checks that they still do. The texts are computed.
- What the tour did is taken back: mileage and search always, example cars on «Пропустити», «Прибрати приклади» or a reload. What the person chose stays.
- `ui/tour/` only presses controls; the controls know nothing about it.

## 8. Phone

Every screen is first made for 360px. The cost and the main action come first.

- **Catalog**: a model is two lines, the whole row opens the card. The search and the price stay pinned. The other filters are in the sheet; the chosen ones stand under the search as chips.
- **Pinned cars**: the comparison is at the top of the catalog whatever the filters are.
- **Card**: the cost and «Додати до порівняння», then the version, then what the cost is made of, then the car's data. Adding closes the card. The heading with the picture, the name, the year and the engine stays on top and shrinks with the scrolling; what it says is not repeated in «Характеристики».
- **Comparison**: the ranking is open, the other sections are folded and remember how they were left. How to read a chart is behind «?».
- **Signs**: the scales mean the comparison, ✕ takes a car off it. There are no stars: they read as a rating.
- **Touch**: sizes are the `--tap-*` tokens; small links catch a finger 10px around them. Fields have a 16px font, or iOS zooms the page.
- **Numbers**: a comma and a dot both work, a tap selects the whole number, an empty field brings the last one back. A number far above the usual is allowed, with «Перевірте кому».
- **Sharing**: the system menu with a picture and a link. On a computer the link is copied, and «Завантажити картинку порівняння» saves the picture.
- By default sums are in hryvnias per month; a choice is remembered.

## Before merging

1. The button starts with a verb and answers the press.
2. The layer closes with Esc and Back, and the focus returns.
3. The empty state explains itself and offers one action.
4. Motion is off for `prefers-reduced-motion`.
5. Looked at on a phone (360–430px) and on a computer.
