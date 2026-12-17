import { readFile } from "fs/promises";
import path from "path";

/**
 * The face the cards draw with, read once per server process: Geist, the
 * site's own (`components/oa/font.ts`), for words, numbers and tickers alike.
 * Satori needs TTF/OTF/WOFF, not WOFF2, so the files live in `assets/og`
 * instead of coming from next/font. They are the `geist` package's static TTFs
 * without hinting and without the GSUB table (kerning kept), whose chained
 * substitutions Satori's font parser does not support. The heaviest weight is
 * 600, as on the site.
 *
 * The paths are spelled out in full so Vercel's file tracing ships them with
 * the route.
 */

export type OgFont = { name: string; data: ArrayBuffer; weight: 400 | 500 | 600; style: "normal" };

let pending: Promise<OgFont[]> | null = null;

async function read(file: string): Promise<ArrayBuffer> {
  const data = await readFile(file);
  return data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer;
}

export function loadOgFonts(): Promise<OgFont[]> {
  if (!pending) {
    pending = Promise.all([
      read(path.join(process.cwd(), "assets/og/geist-400.ttf")),
      read(path.join(process.cwd(), "assets/og/geist-500.ttf")),
      read(path.join(process.cwd(), "assets/og/geist-600.ttf")),
    ])
      .then(([regular, medium, semibold]): OgFont[] => [
        { name: "Geist", data: regular, weight: 400, style: "normal" },
        { name: "Geist", data: medium, weight: 500, style: "normal" },
        { name: "Geist", data: semibold, weight: 600, style: "normal" },
      ])
      .catch((error) => {
        pending = null;
        throw error;
      });
  }
  return pending;
}
