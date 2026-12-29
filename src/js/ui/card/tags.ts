// «Ваші теги» in the card: Enter, a comma or Tab adds a tag, Backspace in the empty field removes the last one, × any.
import type { Car } from "../../types.ts";
import { allTags, carById, state, uniqueTags } from "../../store.ts";
import { tagColor, tagPill } from "../car-html.ts";
import { $, onPress } from "../dom.ts";
import { escapeHtml } from "../text.ts";
import { render } from "../view.ts";

const FIELD_ID = "dtTags";
const SUGGESTIONS = 12;
const SEPARATOR = /[;,]/;
const ADD_KEYS = ["Enter", ",", ";"];

const openCar = () => carById(state.carId)!;
const isField = (element: EventTarget | null): element is HTMLInputElement => (element as Element).id === FIELD_ID;

export function tagEditor({ tags }: Car) {
  const removable = tags.map((tag, i) =>
    tagPill(tag, `<button type="button" data-untag="${i}" aria-label="Прибрати тег ${escapeHtml(tag)}">×</button>`)
  );
  const own = tags.map((tag) => tag.toLowerCase());
  const suggestions = allTags()
    .filter((tag) => !own.includes(tag.toLowerCase()))
    .slice(0, SUGGESTIONS)
    .map((tag) => {
      const text = escapeHtml(tag);
      return `<button type="button" class="utag" style="--tc:${tagColor(tag)}" data-addtag="${text}">${text}</button>`;
    });
  const placeholder = tags.length ? "Ще тег…" : "напр. тест-драйв, замала";
  return (
    `<div class="f dttags dtsec"><label for="${FIELD_ID}">Ваші теги <span class="muted thint">— Enter або кома, щоб додати</span></label>` +
    `<div class="tagbox" id="tagBox">${removable.join("")}<input id="${FIELD_ID}" type="text" autocomplete="off" enterkeyhint="done" aria-label="Додати тег" placeholder="${placeholder}"></div>` +
    `${suggestions.length ? `<div class="tagsugg">Ваші теги: ${suggestions.join("")}</div>` : ""}</div>`
  );
}

function setTags(tags: string[]) {
  openCar().tags = uniqueTags(tags);
  render();
}

function setTagsAndTypeOn(tags: string[]) {
  setTags(tags);
  $(FIELD_ID).focus();
}

/** Takes the text out of the field and returns the tags with it. */
function tagsWithTyped(field: HTMLInputElement) {
  const typed = field.value.split(SEPARATOR);
  field.value = "";
  return [...openCar().tags, ...typed];
}

export function initTags() {
  document.addEventListener("keydown", (event) => {
    const { target: field, key, isComposing } = event;
    if (!isField(field) || isComposing) return;
    const { tags } = openCar();
    if (ADD_KEYS.includes(key) || (key === "Tab" && field.value.trim())) {
      event.preventDefault();
      if (field.value.trim()) setTagsAndTypeOn(tagsWithTyped(field));
    } else if (key === "Backspace" && !field.value && tags.length) {
      event.preventDefault();
      setTagsAndTypeOn(tags.slice(0, -1));
    }
  });
  // a phone keyboard may put a comma without a key press
  document.addEventListener("input", ({ target: field }) => {
    if (isField(field) && SEPARATOR.test(field.value)) setTagsAndTypeOn(tagsWithTyped(field));
  });
  document.addEventListener("focusout", ({ target: field }) => {
    if (isField(field) && field.value.trim()) setTags(tagsWithTyped(field));
  });
  onPress("[data-untag]", ({ dataset }) =>
    setTagsAndTypeOn(openCar().tags.filter((_, i) => i !== Number(dataset.untag)))
  );
  onPress("[data-addtag]", ({ dataset }) => setTagsAndTypeOn([...openCar().tags, dataset.addtag!]));
  onPress("#tagBox", (box, { target }) => {
    if (target === box) $(FIELD_ID).focus();
  });
}
