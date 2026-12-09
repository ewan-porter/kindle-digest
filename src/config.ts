import { readFile } from "node:fs/promises";
import YAML from "yaml";

export interface FeedConfig {
  name: string;
  url: string;
  maxArticles?: number;
  /** Name of env var holding a Cookie header value sent when fetching this feed's articles */
  cookieEnv?: string;
  /** Skip items whose title matches any of these regexes (case-insensitive) */
  excludeTitle?: string[];
}
export interface Config {
  title: string;
  feeds: FeedConfig[];
  minChars: number;
  maxAgeHours: number;
  images: boolean;
}

export async function loadConfig(path = "config.yaml"): Promise<Config> {
  const raw = YAML.parse(await readFile(path, "utf8"));
  return {
    title: raw.title ?? "Daily Digest",
    feeds: raw.feeds ?? [],
    minChars: raw.minChars ?? 800,
    maxAgeHours: raw.maxAgeHours ?? 36,
    images: raw.images ?? true,
  };
}
