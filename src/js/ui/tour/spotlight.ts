// Where the tour's tip and its lit-up places are on the screen. Drawn on every frame: the page under it scrolls and is redrawn.

const PADDING = 6; // px around what is lit up
const SCREEN_EDGE = 3; // a frame never touches the edge of the screen
const TIP_EDGE = 8; // the least from the tip to the edges of the screen
const TIP_SIDE = 12; // and to the sides, where there is a choice
const TIP_GAP = 16; // between the tip and the frame
const CORNER = 12;
const LEAST_FRAME = 70; // a tall target is not cut shorter than this
const ARROW = { half: 7, fromLeft: 18, fromRight: 32 };

interface Frame {
  left: number;
  top: number;
  right: number;
  bottom: number;
}
interface TipSize {
  width: number;
  height: number;
}

const clamp = (value: number, least: number, most: number) => Math.min(Math.max(value, least), most);

/** One frame around several elements; null when none of them is seen. */
function frameAround(elements: (Element | null | undefined)[]) {
  const boxes = elements
    .filter((element) => element != null)
    .map((element) => element.getBoundingClientRect())
    .filter(({ width, height }) => width > 0 && height > 0);
  if (!boxes.length) return null;
  const frame = {
    left: Math.max(Math.min(...boxes.map(({ left }) => left)) - PADDING, SCREEN_EDGE),
    top: Math.max(Math.min(...boxes.map(({ top }) => top)) - PADDING, SCREEN_EDGE),
    right: Math.min(Math.max(...boxes.map(({ right }) => right)) + PADDING, innerWidth - SCREEN_EDGE),
    bottom: Math.min(Math.max(...boxes.map(({ bottom }) => bottom)) + PADDING, innerHeight - SCREEN_EDGE)
  };
  return frame.right > frame.left && frame.bottom > frame.top ? frame : null;
}

/** A target taller than the room left for the tip is framed only as far as the tip lets it show. */
function cutForTip(frame: Frame, tip: TipSize) {
  const lowest = innerHeight - tip.height - TIP_GAP - TIP_SIDE;
  const fitsBeside =
    frame.right + TIP_GAP + tip.width <= innerWidth - TIP_EDGE || frame.left - TIP_GAP - tip.width >= TIP_EDGE;
  const fitsAbove = frame.top - TIP_GAP - tip.height >= TIP_EDGE;
  if (!fitsBeside && !fitsAbove && frame.bottom > lowest && lowest - frame.top >= LEAST_FRAME) frame.bottom = lowest;
}

/** side: "float" when the tip points at nothing. */
interface Place {
  side: "below" | "above" | "float";
  left: number;
  top: number;
}

function placeTip(frame: Frame | undefined, tip: TipSize, host: Element): Place {
  if (!frame) return { side: "float", left: (innerWidth - tip.width) / 2, top: (innerHeight - tip.height) / 2 };
  // inside the card the tip stays within its edges: Safari cuts what pokes out of a dialog, even a fixed element
  const inside = host.tagName === "DIALOG" ? host.getBoundingClientRect() : { left: 0, right: innerWidth };
  const [least, most] = [Math.max(0, inside.left), Math.min(innerWidth, inside.right)];
  const middle = (frame.left + frame.right) / 2 - tip.width / 2;
  const left = Math.min(Math.max(least + TIP_SIDE, middle), most - tip.width - TIP_SIDE);
  const below = frame.bottom + TIP_GAP;
  if (below + tip.height <= innerHeight - TIP_EDGE) return { side: "below", left, top: below };
  const above = frame.top - TIP_GAP - tip.height;
  if (above >= TIP_EDGE) return { side: "above", left, top: above };
  // a low screen: beside the target, or over the bottom edge when there is no room at all
  const beside = clamp(frame.top, TIP_EDGE, innerHeight - tip.height - TIP_EDGE);
  const [toRight, toLeft] = [frame.right + TIP_GAP, frame.left - TIP_GAP - tip.width];
  if (toRight + tip.width <= most - TIP_EDGE) return { side: "float", left: toRight, top: beside };
  if (toLeft >= least + TIP_EDGE) return { side: "float", left: toLeft, top: beside };
  return { side: "float", left, top: innerHeight - tip.height - TIP_SIDE };
}

/** The dimmed page with a round-cornered hole for each frame. */
function maskPath(frames: Frame[]) {
  const holes = frames.map(({ left, top, right, bottom }) => {
    const [width, height] = [right - left, bottom - top];
    const r = Math.min(CORNER, width / 2, height / 2);
    const [across, down] = [width - 2 * r, height - 2 * r];
    const corner = (dx: number, dy: number) => `a${r} ${r} 0 0 1 ${dx} ${dy}`;
    return `M${left + r} ${top}h${across}${corner(r, r)}v${down}${corner(-r, r)}h${-across}${corner(-r, -r)}v${-down}${corner(r, -r)}Z`;
  });
  return `M0 0H${innerWidth}V${innerHeight}H0Z${holes.join("")}`;
}

function drawRings(layer: HTMLElement, tip: HTMLElement, frames: Frame[]) {
  for (const ring of layer.querySelectorAll(".tour-ring")) ring.remove();
  for (const { left, top, right, bottom } of frames) {
    const ring = Object.assign(document.createElement("div"), { className: "tour-ring" });
    Object.assign(ring.style, {
      left: `${left}px`,
      top: `${top}px`,
      width: `${right - left}px`,
      height: `${bottom - top}px`
    });
    tip.before(ring);
  }
}

let lastDrawing = "";

/** The next drawing is made even when nothing has moved: the layer has new content. */
export function forgetSpotlight() {
  lastDrawing = "";
}

/** groups: lists of elements; each list gets one frame, and the tip hangs off the last one. */
export function drawSpotlight(layer: HTMLElement, groups: (Element | null | undefined)[][]) {
  const tip = layer.querySelector<HTMLElement>(".tour-tip")!;
  const tipSize = { width: tip.offsetWidth, height: tip.offsetHeight };
  const frames = groups.map(frameAround).filter((frame) => frame !== null);
  if (frames.length) cutForTip(frames.at(-1)!, tipSize);
  const drawing = JSON.stringify([frames, tipSize, innerWidth, innerHeight]);
  if (drawing === lastDrawing) return;
  lastDrawing = drawing;

  layer.querySelector(".tour-mask path")!.setAttribute("d", maskPath(frames));
  drawRings(layer, tip, frames);
  const frame = frames.at(-1);
  const { side, left, top } = placeTip(frame, tipSize, layer.parentElement!);
  tip.className = `tour-tip ${side}`;
  Object.assign(tip.style, { left: `${Math.round(left)}px`, top: `${Math.round(top)}px`, visibility: "" });
  if (!frame) return;
  const arrow = (frame.left + frame.right) / 2 - left - ARROW.half;
  tip.style.setProperty("--ax", `${Math.round(clamp(arrow, ARROW.fromLeft, tipSize.width - ARROW.fromRight))}px`);
}
