// Turns private/premium-content.json into SQL you paste into Supabase → SQL Editor.
// Usage: node scripts/make-premium-seed.mjs   → writes private/premium-seed.sql
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const src = new URL("../private/premium-content.json", import.meta.url);
const out = new URL("../private/premium-seed.sql", import.meta.url);
const json = JSON.stringify(JSON.parse(readFileSync(src, "utf8"))); // validates + minifies

const tag = "$premium$";
if (json.includes(tag)) throw new Error(`Content contains ${tag}; pick another dollar-quote tag.`);

writeFileSync(out,
  `insert into public.premium_content (id, body) values ('v1', ${tag}${json}${tag}::jsonb)\n` +
  `on conflict (id) do update set body = excluded.body, updated_at = now();\n`);
console.log(`Wrote ${fileURLToPath(out)} (${json.length.toLocaleString()} chars). Paste it into the Supabase SQL editor.`);
