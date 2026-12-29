// Number fields of the settings: plain text with a numeric keyboard, because type="number" silently drops a comma, and «1,8»
// became 18. A comma and a dot both mean the decimal point, spaces between thousands are ignored.
// Tapping a field selects the whole number, so that what is typed replaces it.

const FIELD = "[data-num]";

/** NaN when it is not a number. */
export function readNumber(text: string) {
  const number = text.replace(/\s/g, "").replace(",", ".");
  return /^(\d+\.?\d*|\.\d+)$/.test(number) ? parseFloat(number) : NaN;
}

export const writeNumber = (value: number) => String(value).replace(".", ",");

const isField = (element: EventTarget | null): element is HTMLInputElement =>
  (element as Element).matches?.(FIELD) ?? false;
const selectAll = (field: HTMLInputElement) => field.setSelectionRange(0, field.value.length); // Safari ignores select() while focusing

export function initNumberFields() {
  let untouched: { field: HTMLInputElement; value: string } | null = null; // focused, and nothing is typed yet
  let isTapping = false; // the tap that focused the field is not over

  const isUntouched = (field: HTMLInputElement) =>
    untouched?.field === field && field.value === untouched.value && document.activeElement === field;
  const isAllSelected = ({ selectionStart, selectionEnd, value }: HTMLInputElement) =>
    selectionStart === 0 && selectionEnd === value.length;

  document.addEventListener("focusin", ({ target: field }) => {
    if (!isField(field)) return;
    untouched = { field, value: field.value };
    isTapping = true;
    selectAll(field);
    setTimeout(() => isUntouched(field) && selectAll(field)); // the tap puts the caret where the finger was
  });
  document.addEventListener("focusout", ({ target: field }) => {
    if (untouched?.field === field) untouched = null;
  });

  // Safari places the caret on mouseup, after focus
  const selectAgain = (event: MouseEvent) => {
    const field = event.target as HTMLInputElement;
    const hasCaret = field.selectionStart === field.selectionEnd;
    if (!isTapping || !isUntouched(field) || !hasCaret) return;
    if (event.type === "mouseup") event.preventDefault();
    selectAll(field);
  };
  document.addEventListener("mouseup", selectAgain);
  document.addEventListener("click", (event) => {
    selectAgain(event);
    isTapping = false;
  });

  // the first digit replaces the old number even where the browser kept the caret; starting with Backspace edits it as usual
  document.addEventListener("beforeinput", (event) => {
    const { target: field, inputType, data } = event;
    if (!isField(field) || !untouched) return;
    const isReplacing = isUntouched(field) && inputType === "insertText" && data && !isAllSelected(field);
    untouched = null;
    if (!isReplacing) return;
    event.preventDefault();
    field.value = data;
    field.setSelectionRange(data.length, data.length);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
