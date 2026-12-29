// The frame of a static page: head with link previews, icons and styles.
import { escapeHtml } from "../../src/js/ui/text.ts";
import { versioned } from "./site.ts";

export const SITE_NAME = "ТачкоМетр";
export const SITE_IMAGE = { file: "og-image.png", description: "ТачкоМетр: скільки авто коштує насправді" };

export interface Page {
  /** For search engines; shareTitle for link previews, when it is another one. */
  title: string;
  shareTitle?: string;
  description: string;
  /** Full addresses. */
  address: string;
  image: string;
  /** Describes the picture. */
  imageText: string;
  /** The way to the site's folder: "../" for a page one folder deep. */
  up: string;
  head?: string;
  bodyClass?: string;
  body: string;
}

export function htmlPage({
  title,
  shareTitle = title,
  description,
  address,
  image,
  imageText,
  up,
  head = "",
  bodyClass = "",
  body
}: Page) {
  return `<!doctype html>
<html lang="uk">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="theme-color" content="#365C48">
<title>${escapeHtml(title)}</title>
<meta name="description" content="${escapeHtml(description)}">
<link rel="canonical" href="${address}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${SITE_NAME}">
<meta property="og:locale" content="uk_UA">
<meta property="og:title" content="${escapeHtml(shareTitle)}">
<meta property="og:description" content="${escapeHtml(description)}">
<meta property="og:url" content="${address}">
<meta property="og:image" content="${image}">
<meta property="og:image:type" content="image/png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${escapeHtml(imageText)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="${image}">
<link rel="icon" type="image/svg+xml" href="${up}favicon.svg">
<link rel="icon" type="image/png" sizes="32x32" href="${up}favicon-32.png">
<link rel="apple-touch-icon" href="${up}apple-touch-icon.png">
<link rel="stylesheet" href="${up}${versioned("css/tokens.css")}">
<link rel="stylesheet" href="${up}${versioned("css/pages.css")}">
<script type="module" src="${up}${versioned("js/model-page.js")}"></script>
${head}</head>
<body${bodyClass && ` class="${bodyClass}"`}>
${body}
</body>
</html>
`;
}
