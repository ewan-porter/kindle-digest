import { writeFile, mkdir } from "node:fs/promises";
import { loadConfig } from "./config.js";
import { listCandidates, extract, pMap, PaywalledError, urlKey } from "./fetch.js";
import { buildEpub } from "./epub.js";
import { sendToKindle } from "./send.js";
import { loadSent, saveSent } from "./state.js";

// Load .env for local runs; absent on CI, where secrets come from the environment.
// Variables already set in the environment take precedence over the file.
try {
  process.loadEnvFile();
} catch (e) {
  if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
}

const dryRun = process.argv.includes("--dry-run");
// Catch-up: `--catch-up 10` locally, or CATCH_UP=10 (set by the workflow's Run button). 0/empty = normal run.
const flag = process.argv.indexOf("--catch-up");
const catchUp = parseInt((flag >= 0 ? process.argv[flag + 1] : process.env.CATCH_UP) ?? "", 10) || undefined;

async function main() {
  const cfg = await loadConfig();
  const sent = await loadSent();
  const sentKeys = new Set(sent.map(urlKey));

  const candidates = await listCandidates(cfg, sentKeys, catchUp);
  console.log(
    catchUp
      ? `Catch-up: ${candidates.length} unsent articles (asked for ${catchUp}; the feed only holds the latest ~15)`
      : `${candidates.length} new candidate articles`,
  );

  // A paywall hit means the member cookie is missing/expired: fail the run so GitHub emails you
  // (sent-state isn't saved, so nothing is lost; fix the secret and re-run).
  let paywalled = 0;
  const results = await pMap(candidates, 4, (c) =>
    extract(c, cfg).catch((e) => {
      if (e instanceof PaywalledError) { paywalled++; return null; }
      throw e;
    }),
  );
  if (paywalled > 0) {
    throw new Error(`${paywalled} article(s) came back paywalled. The membership cookie is missing or expired; refresh the secret.`);
  }
  const articles = results.filter((a) => a !== null);
  if (articles.length === 0) {
    console.log("Nothing new to send.");
    return;
  }

  const date = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/London" });
  const book = await buildEpub(cfg.title, date, articles);
  const filename = `${cfg.title.replace(/[^\w -]/g, "")} ${new Date().toISOString().slice(0, 10)}.epub`;
  console.log(`Built ${filename}: ${articles.length} articles, ${(book.length / 1e6).toFixed(1)} MB`);

  // Base64 inflates attachments ~33%, so this keeps the email under Gmail's 25MB cap
  if (book.length > 18e6) throw new Error("EPUB too large to email (>18MB); set images: false or reduce maxArticles");

  if (dryRun) {
    await mkdir("out", { recursive: true });
    await writeFile(`out/${filename}`, book);
    console.log(`Dry run: wrote out/${filename}, not sending.`);
    return;
  }

  await sendToKindle(book, filename, `${cfg.title} – ${date}`);
  await saveSent([...sent, ...articles.map((a) => a.url)]);
  console.log("Sent to Kindle.");
}

main().catch((e) => { console.error(e); process.exit(1); });
