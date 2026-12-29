// auto/og-data.json: what scripts/build_model_pages.ts writes for the pictures that scripts/render_og_images.ts draws.

export interface PreviewData {
  slug: string;
  name: string;
  years: string;
  fuels: string;
  perMonth: string;
  perYear: string;
  /** Per month, from the cheapest version to the dearest. */
  range: string;
  parts: { name: string; color: string; amount: number }[];
}
