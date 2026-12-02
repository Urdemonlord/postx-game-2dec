// STACK! entry for the make.fun video-on-X bounty (Node 22, standard library only).
// It copies POST.json from the repository root to /output/POST.json, where the
// gate reads it. That is all the program has to do. The entry is the post itself:
// a short video about an AI coding agent building a tiny browser game from one
// prompt, posted natively on X with make.fun / @makefunai and a play code in its
// text. Nothing this program writes about the post is scored.
//
// POST.json ships with a placeholder address, so the gate refuses it as it
// stands (valid 0). Replace it with the post's address before submitting.
//
// Outside the grader's container, MAKEFUN_BOT_DIR and MAKEFUN_OUTPUT_DIR stand
// in for /bot and /output:
//   mkdir -p out && MAKEFUN_BOT_DIR=. MAKEFUN_OUTPUT_DIR=out node main.ts

import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const BOT_DIR = process.env.MAKEFUN_BOT_DIR ?? '/bot';
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Authored check: POST.json must be a JSON object naming a url string. A url
// that is not yet an X post address (the placeholder, before the post goes up)
// only warns, so the program still runs the way the grader runs it; the gate
// itself refuses a non-post url at submit time.
const postPath = join(BOT_DIR, 'POST.json');
const parsed: unknown = JSON.parse(readFileSync(postPath, 'utf8'));
if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
  throw new Error('POST.json must be a JSON object with a url field');
}
const url = (parsed as { url?: unknown }).url;
if (typeof url !== 'string') {
  throw new Error('POST.json url must be a string');
}
if (!/^https:\/\/(www\.|mobile\.)?(x\.com|twitter\.com)\/\w+\/status\/\d+$/.test(url)) {
  console.warn(`warning: POST.json url is not an X post address yet: ${url}`);
  console.warn('warning: replace it with the real post address before submitting.');
}

mkdirSync(OUTPUT_DIR, { recursive: true });
copyFileSync(postPath, join(OUTPUT_DIR, 'POST.json'));
