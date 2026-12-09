import Parser from "rss-parser";
import { JSDOM, VirtualConsole } from "jsdom";
import { Readability } from "@mozilla/readability";
import type { Config } from "./config.js";

export interface Article {
  url: string;
  title: string;
  byline?: string;
  section: string;
  published?: Date;
  html: string;
  textLength: number;
}

export class PaywalledError extends Error {}

export interface Candidate {
  url: string;
  title: string;
  section: string;
  published?: Date;
  cookieEnv?: string;
}

export const UA =
  "Mozilla/5.0 (compatible; kindle-digest/1.0; personal reading use)";
const parser = new Parser({ headers: { "User-Agent": UA }, timeout: 20000 });

export const urlKey = (u: string) => u.split("?")[0];

/**
 * Newest unsent articles per feed, capped at maxArticles.
 * catchUp: ignore the age window and take up to this many instead (limited by the feed's length).
 */
export async function listCandidates(cfg: Config, sent: Set<string>, catchUp?: number) {
  const cutoff = catchUp ? 0 : Date.now() - cfg.maxAgeHours * 3600_000;
  const out: Candidate[] = [];
  for (const feed of cfg.feeds) {
    try {
      const parsed = await parser.parseURL(feed.url);
      const items = parsed.items
        .filter((i) => i.link)
        .map((i) => ({
          url: i.link!,
          title: i.title ?? i.link!,
          section: feed.name,
          published: i.isoDate ? new Date(i.isoDate) : undefined,
          cookieEnv: feed.cookieEnv,
        }))
        .filter((i) => !(feed.excludeTitle ?? []).some((re) => new RegExp(re, "i").test(i.title)))
        .filter((i) => !i.published || i.published.getTime() >= cutoff)
        .filter((i) => !sent.has(urlKey(i.url))) // before the cap, so sent items don't use up places
        .slice(0, catchUp ?? feed.maxArticles ?? 10);
      out.push(...items);
    } catch (e) {
      console.warn(`Feed failed: ${feed.name} (${(e as Error).message})`);
    }
  }
  // de-dupe by URL (ignoring query string)
  const seen = new Set<string>();
  return out.filter((c) => {
    const key = urlKey(c.url);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export async function extract(
  c: Candidate,
  cfg: Config,
): Promise<Article | null> {
  try {
    const cookie = c.cookieEnv ? process.env[c.cookieEnv] : undefined;
    const res = await fetch(c.url, {
      headers: { "User-Agent": UA, Accept: "text/html", ...(cookie ? { Cookie: cookie } : {}) },
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const html = await res.text();
    const vc = new VirtualConsole(); // silence jsdom CSS noise
    const dom = new JSDOM(html, { url: res.url || c.url, virtualConsole: vc });
    const doc = dom.window.document;

    // Ghost renders this block in place of the body when the reader isn't entitled to the post.
    // Check the DOM, not the raw HTML: the site's inline CSS mentions the class on every page.
    if (
      doc.querySelector(".gh-post-upgrade-cta") ||
      /This post is for (paid |paying )?(members|subscribers)/i.test(doc.body?.textContent ?? "")
    ) {
      throw new PaywalledError(c.url);
    }

    // Make lazy-loaded / relative images absolute and usable
    doc.querySelectorAll("img").forEach((img) => {
      const lazy = img.getAttribute("data-src") || img.getAttribute("data-lazy-src");
      if (lazy) img.setAttribute("src", lazy);
      const src = img.getAttribute("src");
      if (src) {
        try { img.setAttribute("src", new URL(src, res.url || c.url).href); } catch { img.remove(); }
      }
      img.removeAttribute("srcset");
      img.removeAttribute("loading");
    });
    if (!cfg.images) doc.querySelectorAll("img, picture, figure").forEach((n) => n.remove());

    const art = new Readability(doc).parse();
    if (!art || !art.content) { console.log(`Skip (no readable text): ${c.title}`); return null; }
    const len = art.textContent?.trim().length ?? 0;
    if (len < cfg.minChars) { console.log(`Skip (short, ${len} chars): ${c.title}`); return null; }
    return {
      url: c.url,
      title: art.title || c.title,
      byline: art.byline ?? undefined,
      section: c.section,
      published: c.published,
      html: art.content,
      textLength: len,
    };
  } catch (e) {
    if (e instanceof PaywalledError) throw e;
    console.warn(`Skip ${c.url}: ${(e as Error).message}`);
    return null;
  }
}

export async function pMap<T, R>(items: T[], limit: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        results[i] = await fn(items[i]);
      }
    }),
  );
  return results;
}
