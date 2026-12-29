// Pieces of HTML about a car that several parts of the site show: fuel, class, tags, price, the button that takes it off the comparison.
import type { Car, Fuel } from "../types.ts";
import { classLabel } from "../data/labels.ts";
import { icon } from "./dom.ts";
import { fullName } from "./names.ts";
import { escapeHtml } from "./text.ts";

/** A fuel with its coloured dot. The fuel filter shows the same dots, so it doubles as a legend. */
export const fuelHtml = (fuel: Fuel, text: string) =>
  `<span class="fu"><i class="fdot" style="background:var(--f-${fuel})"></i><span class="fnm">${escapeHtml(text)}</span></span>`;

/** The size word goes in a span of its own: the catalog leaves it out on a phone. */
export function classHtml(car: Car) {
  const [first, ...rest] = classLabel(car).split(" ");
  return rest.length ? `<span class="cla">${first} </span>${rest.join(" ")}` : first;
}

// ---- tags ----

const TAG_COLORS = 8; // --c1 … --c8 in tokens.css
const HASH_FACTOR = 31;

/** The same tag always gets the same colour. */
export function tagColor(tag: string) {
  let hash = 0;
  for (const char of tag.toLowerCase()) hash = (hash * HASH_FACTOR + char.charCodeAt(0)) >>> 0;
  return `var(--c${(hash % TAG_COLORS) + 1})`;
}

/** extra: HTML after the text, such as a button. */
export const tagPill = (tag: string, extra = "") =>
  `<span class="utag" style="--tc:${tagColor(tag)}">${escapeHtml(tag)}${extra}</span>`;

export const tagPills = (tags: string[]) => tags.map((tag) => tagPill(tag)).join("");

// ---- the comparison ----

/** The scales are only a sign that a car is in the comparison; ✕ is the way out. tag: "span" inside another button. */
export function removeButton(car: Car, tag: "button" | "span" = "button") {
  const role = tag === "button" ? 'type="button"' : 'role="button" tabindex="0"';
  const label = escapeHtml(`Прибрати ${fullName(car)} з порівняння`);
  return `<${tag} ${role} class="rmx" data-star="${escapeHtml(car.id)}" aria-label="${label}" title="Прибрати з порівняння">${icon("x")}</${tag}>`;
}
