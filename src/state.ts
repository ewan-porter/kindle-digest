import { readFile, writeFile, mkdir } from "node:fs/promises";

const PATH = "state/sent.json";
const KEEP = 2000;

export async function loadSent(): Promise<string[]> {
  try { return JSON.parse(await readFile(PATH, "utf8")); } catch { return []; }
}
export async function saveSent(urls: string[]) {
  await mkdir("state", { recursive: true });
  await writeFile(PATH, JSON.stringify(urls.slice(-KEEP), null, 1) + "\n");
}
