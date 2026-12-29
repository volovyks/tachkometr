// Drawing the pictures that «Поділитися» sends. They are drawn in the browser and nothing is uploaded.
// 1080×1350 (4:5) is shown whole by messengers and by the feeds of Facebook and Instagram, and fits a story too.

export const PICTURE = { width: 1080, height: 1350 };
export const SITE_ADDRESS = "tachkometr.com.ua";

const FONT = '"Archivo", "Helvetica Neue", Arial, sans-serif';
const LOGO = ".brand .logo";
const SLOGAN_TEXT = ".brand .slogan";
/** In sizes of the letters: the logo, the gap after it, the middle of the two lines, and the slogan under the name. */
const LOGO_SCALE = 1.7;
const LOGO_GAP = 0.36;
const LINES_MIDDLE = 0.02;
const SLOGAN = { size: 0.54, line: 0.74 };
const ELLIPSIS = "…";
const FULL_CIRCLE = 2 * Math.PI;

/** The value of a design token, such as "--accent". */
export const token = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

/** The path of a square with round corners. */
const roundSquare = (side: number, r: number) => {
  const corner = (x: number, y: number) => `A${r} ${r} 0 0 1 ${x} ${y}`;
  const far = side - r;
  return `M${r} 0H${far}${corner(side, r)}V${far}${corner(far, side)}H${r}${corner(0, far)}V${r}${corner(r, 0)}Z`;
};

interface Font {
  size: number;
  weight?: number;
}
export interface TextStyle extends Font {
  color: string;
}

export class Painter {
  canvas: HTMLCanvasElement;
  context: CanvasRenderingContext2D;

  constructor() {
    this.canvas = Object.assign(document.createElement("canvas"), PICTURE);
    this.context = this.canvas.getContext("2d")!;
    this.context.textBaseline = "alphabetic";
    this.rect(0, 0, PICTURE.width, PICTURE.height, token("--bg"));
  }

  #setFont({ size, weight = 400 }: Font) {
    this.context.font = `${weight} ${size}px ${FONT}`;
  }

  widthOf(text: string, style: Font) {
    this.#setFont(style);
    return this.context.measureText(text).width;
  }

  /** Writes a line. align: the side that x stands for. */
  text(text: string, x: number, y: number, style: TextStyle, align: "left" | "right" = "left") {
    this.#setFont(style);
    this.context.fillStyle = style.color;
    this.context.textAlign = align;
    this.context.fillText(text, x, y);
  }

  /** Splits a text into lines no wider than given; what does not fit into the last line is cut with «…». */
  lines(text: string, width: number, style: Font, maxLines: number) {
    const fits = (line: string) => this.widthOf(line, style) <= width;
    const lines: string[] = [];
    for (const word of text.split(" ")) {
      const longer = lines.length ? `${lines.at(-1)} ${word}` : word;
      if (lines.length && (fits(longer) || lines.length === maxLines)) lines[lines.length - 1] = longer;
      else lines.push(word);
    }
    let last = lines.pop()!;
    if (!fits(last)) {
      while (last.length > 1 && !fits(last + ELLIPSIS)) last = last.slice(0, -1);
      last += ELLIPSIS;
    }
    return [...lines, last];
  }

  /** Writes lines one under another and returns the y of the next line. */
  paragraph(lines: string[], x: number, y: number, lineHeight: number, style: TextStyle) {
    lines.forEach((line, i) => this.text(line, x, y + i * lineHeight, style));
    return y + lines.length * lineHeight;
  }

  rect(x: number, y: number, width: number, height: number, color: string) {
    this.context.fillStyle = color;
    this.context.fillRect(x, y, width, height);
  }

  dot(x: number, y: number, radius: number, color: string) {
    this.context.fillStyle = color;
    this.context.beginPath();
    this.context.arc(x, y, radius, 0, FULL_CIRCLE);
    this.context.fill();
  }

  /** The logo from the header of the page. An <img> of the file would load later, and the picture must be ready at once. */
  #logo(x: number, y: number, size: number) {
    const { context } = this;
    const logo = document.querySelector<SVGSVGElement>(LOGO)!;
    const { width } = logo.viewBox.baseVal;
    context.save();
    context.translate(x, y);
    context.scale(size / width, size / width);
    for (const shape of logo.querySelectorAll<SVGRectElement | SVGPathElement>("rect, path")) {
      const { fill, stroke, strokeWidth, strokeLinecap, strokeLinejoin } = getComputedStyle(shape);
      const path = new Path2D(
        shape.getAttribute("d") ?? roundSquare(width, (shape as SVGRectElement).rx.baseVal.value)
      );
      context.save();
      const own = shape.transform.baseVal.consolidate()?.matrix;
      if (own) context.transform(own.a, own.b, own.c, own.d, own.e, own.f);
      Object.assign(context, { lineWidth: parseFloat(strokeWidth), lineCap: strokeLinecap, lineJoin: strokeLinejoin });
      if (fill !== "none") Object.assign(context, { fillStyle: fill }).fill(path);
      if (stroke !== "none") Object.assign(context, { strokeStyle: stroke }).stroke(path);
      context.restore();
    }
    context.restore();
  }

  /** As in the header of the site: the logo, the name («Тачко» dark, «Метр» in clay) and the slogan under it. y: the line of the name. */
  siteName(left: number, y: number, size: number) {
    const style = { size, weight: 800 };
    const logoSize = size * LOGO_SCALE;
    this.#logo(left, y + size * LINES_MIDDLE - logoSize / 2, logoSize);
    const x = left + logoSize + size * LOGO_GAP;
    this.text("Тачко", x, y, { ...style, color: token("--ink") });
    this.text("Метр", x + this.widthOf("Тачко", style), y, { ...style, color: token("--mark") });
    const slogan = document.querySelector(SLOGAN_TEXT)!.textContent;
    this.text(slogan, x, y + size * SLOGAN.line, { size: size * SLOGAN.size, weight: 500, color: token("--muted") });
  }

  dataUrl() {
    return this.canvas.toDataURL("image/png");
  }

  /** Not toBlob(): Safari opens the share menu only straight from a tap, and an asynchronous call may come too late for it. */
  file(name: string) {
    const bytes = Uint8Array.from(atob(this.dataUrl().split(",")[1]), (char) => char.charCodeAt(0));
    return new File([bytes], name, { type: "image/png" });
  }
}
