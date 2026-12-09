import * as epubLib from "epub-gen-memory";
const epub = ((epubLib as any).default?.default ?? (epubLib as any).default ?? epubLib) as typeof import("epub-gen-memory").default;
import { JSDOM } from "jsdom";
import sharp from "sharp";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { pMap, UA, type Article } from "./fetch.js";

const CSS = `
body { font-family: serif; line-height: 1.45; }
h1 { font-size: 1.4em; margin-bottom: 0.2em; }
.meta { font-size: 0.8em; color: #555; margin-bottom: 1em; }
img { max-width: 100%; height: auto; }
figcaption { font-size: 0.8em; color: #555; }
`;

// Kindle screens are ~1072–1264px wide; anything bigger is wasted bytes.
const MAX_W = 1000;
const MAX_H = 1400;
const JPEG_QUALITY = 70;

async function shrinkImage(url: string): Promise<Buffer> {
  const res = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const input = Buffer.from(await res.arrayBuffer());
  return sharp(input, { animated: false })
    .rotate() // honour EXIF orientation
    .resize({ width: MAX_W, height: MAX_H, fit: "inside", withoutEnlargement: true })
    .flatten({ background: "#ffffff" }) // transparent PNGs would otherwise turn black
    .jpeg({ quality: JPEG_QUALITY, mozjpeg: true })
    .toBuffer();
}

/** Download, downscale and recompress every image; rewrite <img src> to local file:// copies. */
async function localiseImages(articles: Article[], dir: string): Promise<Article[]> {
  let n = 0;
  let inBytes = 0;
  const out = await pMap(articles, 2, async (a) => {
    const doc = new JSDOM(`<body>${a.html}</body>`).window.document;
    await pMap([...doc.querySelectorAll("img")], 6, async (img) => {
      const src = img.getAttribute("src");
      if (!src || !/^https?:/i.test(src)) return void img.remove();
      try {
        const jpg = await shrinkImage(src);
        const file = join(dir, `img${n++}.jpg`);
        await writeFile(file, jpg);
        inBytes += jpg.length;
        img.setAttribute("src", pathToFileURL(file).href);
      } catch (e) {
        console.warn(`Dropping image ${src}: ${(e as Error).message}`);
        img.remove();
      }
    });
    return { ...a, html: doc.body.innerHTML };
  });
  console.log(`Images: ${n} at ≤${MAX_W}px, ${(inBytes / 1e6).toFixed(1)} MB total`);
  return out;
}

export async function buildEpub(title: string, date: string, articles: Article[]): Promise<Buffer> {
  const dir = await mkdtemp(join(tmpdir(), "kindle-digest-"));
  try {
    const local = await localiseImages(articles, dir);
    const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
    const chapters = local.map((a) => ({
      title: a.title,
      author: a.byline,
      content:
        `<p class="meta">${esc(a.section)}${a.byline ? " · " + esc(a.byline) : ""}` +
        `${a.published ? " · " + a.published.toUTCString().slice(5, 16) : ""}</p>` +
        a.html,
    }));
    return await epub(
      {
        title: `${title} – ${date}`,
        author: "Kindle Digest",
        css: CSS,
        tocTitle: "In this edition",
        verbose: false,
        ignoreFailedDownloads: true,
      },
      chapters,
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
