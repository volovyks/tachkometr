// «Поділитися»: the phone's share menu, or a copy where there is none. Used in the card, the comparison and the model pages.
import { countEvent } from "./analytics.ts";
import { confirmPress, isTouchScreen } from "./feedback.ts";

/** Copies the text. Resolves to false when the browser does not allow it. */
export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** The address of the site's root, also when the page is opened as /index.html. */
export const siteUrl = () => location.origin + location.pathname.replace(/[^/]*$/, "");

const hasShareMenu = () => isTouchScreen() && Boolean(navigator.share);
export const canSendPictures = () => hasShareMenu() && Boolean(navigator.canShare);

const busyButtons = new WeakSet(); // their share menu is open

interface Message {
  /** The part of the button that answers «Скопійовано». */
  label: HTMLElement;
  title: string;
  /** The link is its last word and never a separate field, because several apps drop one of the two. */
  text: string;
  /** It must be ready at the press: Safari opens the menu only straight from a tap. */
  picture?: File | null;
  /** The name of an event, see countEvent(). */
  eventPath: (action: string, variant?: string) => string;
  eventTitle: string;
  /** Counts the press itself. */
  countPress: (hasPicture: boolean) => void;
}

/** Sends a message by a press of the button. */
export async function sendMessage(button: HTMLElement, message: Message) {
  const { title, text, picture, eventPath, eventTitle, countPress } = message;
  if (busyButtons.has(button)) return;
  if (!hasShareMenu()) {
    countPress(false);
    // the browser inside Telegram, Viber or Facebook has no share menu
    if (isTouchScreen()) countEvent(eventPath("share-nomenu"), navigator.userAgent);
    await copyMessage(button, message);
    return;
  }
  const data: ShareData = { title, text };
  const files = picture ? [picture] : null;
  if (files && navigator.canShare?.({ ...data, files })) data.files = files;
  countPress(Boolean(data.files));
  busyButtons.add(button);
  try {
    await navigator.share(data); // succeeds only when an app was picked in the menu
    countEvent(eventPath("shared", "-app"), eventTitle);
  } catch (error) {
    const { name, message: details } = error as Error;
    if (name !== "AbortError") {
      countEvent(eventPath("share-error"), `${name}: ${details}`);
      await copyMessage(button, message);
    } // otherwise the menu was closed
  } finally {
    busyButtons.delete(button);
  }
}

async function copyMessage(button: HTMLElement, { label, text, eventPath, eventTitle }: Message) {
  if (await copyText(text)) {
    countEvent(eventPath("shared", "-copy"), eventTitle);
    confirmPress(button, "Скопійовано, вставте в чат", label);
  } else prompt("Скопіюйте й надішліть:", text);
}
