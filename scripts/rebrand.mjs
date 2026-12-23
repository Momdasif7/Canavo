#!/usr/bin/env node
/**
 * Rebrand the whole code base in one go (no dependencies).
 *
 *   node scripts/rebrand.mjs "New Name" [--slug newname] [--tagline "Your tagline"] [--dry-run]
 *   npm run rebrand -- "New Name" --slug newname
 *
 * What it does, in every tracked text file (git ls-files; without git it walks the tree,
 * skipping node_modules, .git, build output and binary files):
 *   CANAVO  -> NEW NAME     (upper-case form; NEW_NAME when glued to an identifier)
 *   Canavo  -> New Name     (as given; NewName when glued to an identifier, e.g. CanavoDB)
 *   canavo  -> newname      (slug: npm scope @newname/..., DB / docker / role names,
 *                            domains such as newname.local, bundle ids in.newname.app)
 *   "Canteen Avatar Order" -> --tagline (default: "Point of Sale & Business Management")
 * Files and directories whose name contains "canavo" are renamed too.
 *
 * The slug must be lower-case letters and digits only (no hyphens/underscores): it ends up
 * in JS identifiers, SQL identifiers (canavo_outlets), env names, npm scopes and hostnames,
 * and only [a-z][a-z0-9]* is valid in all of them. Default: the name, lower-cased, with
 * everything but a-z0-9 removed.
 *
 * Lockfiles (package-lock.json, apps/mobile/package-lock.json) are edited in place like any
 * other file: "canavo" appears there only as workspace package names / link paths, which
 * carry no integrity hash, so `npm ci` keeps working and no regeneration is needed.
 *
 * Run it on a clean checkout, then review `git diff`. Not touched: this script itself,
 * binary files (images, fonts — replace logos/icons in apps/web/public and apps/mobile/assets
 * by hand), and existing databases (rename DB/roles, or start from a fresh database).
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const SELF = fileURLToPath(import.meta.url);
const ROOT = path.resolve(path.dirname(SELF), "..");

// ---- args ---------------------------------------------------------------------------------
const args = process.argv.slice(2);
const opt = (flag) => {
  const i = args.indexOf(flag);
  if (i === -1) return undefined;
  const v = args[i + 1];
  if (v === undefined || v.startsWith("--")) fail(`${flag} needs a value`);
  args.splice(i, 2);
  return v;
};
function fail(msg) {
  console.error(`rebrand: ${msg}\nusage: node scripts/rebrand.mjs "New Name" [--slug newname] [--tagline "..."] [--dry-run]`);
  process.exit(1);
}
const dryRun = args.includes("--dry-run");
if (dryRun) args.splice(args.indexOf("--dry-run"), 1);
const slugArg = opt("--slug");
const tagline = opt("--tagline") ?? "Point of Sale & Business Management";
const name = (args.shift() ?? "").trim();
if (!name || args.length) fail(args.length ? `unexpected argument(s): ${args.join(" ")}` : "missing new name");
if (/canavo/i.test(name)) fail("new name still contains the old brand");

const slug = slugArg ?? name.toLowerCase().replace(/[^a-z0-9]/g, "");
if (!/^[a-z][a-z0-9]*$/.test(slug)) fail(`slug "${slug}" must match [a-z][a-z0-9]* (pass --slug)`);
const upper = name.toUpperCase();
const ident = name.replace(/[^A-Za-z0-9]+(.)?/g, (_, c) => (c ? c.toUpperCase() : "")).replace(/^[a-z]/, (c) => c.toUpperCase()) || slug;
const upperIdent = name.toUpperCase().replace(/[^A-Z0-9]+/g, "_").replace(/^_|_$/g, "") || slug.toUpperCase();
if (!/^[A-Za-z]/.test(ident)) fail(`name must start with a letter`);

// ---- files --------------------------------------------------------------------------------
// Only used when walking a tree without git (tracked files are always source).
const SKIP_DIRS = new Set(["node_modules", ".git", ".next", "dist", ".turbo", ".expo", "coverage", ".stryker-tmp", ".vercel", "playwright-report", "test-results"]);
const BINARY_EXT = /\.(png|jpe?g|gif|webp|ico|icns|bmp|tiff?|pdf|zip|gz|tgz|xz|7z|woff2?|ttf|otf|eot|mp[34]|mov|wav|ogg|jar|keystore|jks|p12|db|sqlite|xlsx|docx|wasm|node)$/i;

function listFiles() {
  try {
    const out = execFileSync("git", ["ls-files", "-z"], { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 1 << 28 });
    const files = out.split("\0").filter(Boolean);
    if (files.length) return files.filter((f) => fs.existsSync(path.join(ROOT, f)));
  } catch {
    /* not a git checkout: walk the tree */
  }
  const files = [];
  const walk = (rel) => {
    for (const e of fs.readdirSync(path.join(ROOT, rel), { withFileTypes: true })) {
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) {
        if (!SKIP_DIRS.has(e.name)) walk(r);
      } else if (e.isFile()) files.push(r);
    }
  };
  walk("");
  return files;
}

const isBinary = (buf) => buf.subarray(0, 8000).includes(0);

// Order matters: tagline first (it may sit next to the brand), then identifier-glued forms.
const rules = [
  [/Canteen Avatar Order/g, tagline],
  [/(?<=[A-Za-z0-9_$])CANAVO|CANAVO(?=[A-Za-z0-9_$])/g, upperIdent],
  [/CANAVO/g, upper],
  [/(?<=[A-Za-z0-9_$])Canavo|Canavo(?=[A-Za-z0-9_$])/g, ident],
  [/Canavo/g, name],
  [/canavo/gi, slug], // anything left (lower-case or odd casing) -> slug
];

const files = listFiles();
const relSelf = path.relative(ROOT, SELF).split(path.sep).join("/");
let changedFiles = 0;
let replacements = 0;
const perForm = {};
for (const rel of files) {
  if (rel === relSelf || BINARY_EXT.test(rel)) continue;
  const abs = path.join(ROOT, rel);
  const buf = fs.readFileSync(abs);
  if (isBinary(buf)) continue;
  let text = buf.toString("utf8");
  if (!/canavo|Canteen Avatar Order/i.test(text)) continue;
  for (const [re, to] of rules) {
    text = text.replace(re, (m) => {
      replacements++;
      perForm[m] = (perForm[m] ?? 0) + 1;
      return to;
    });
  }
  changedFiles++;
  if (!dryRun) fs.writeFileSync(abs, text);
}

// Rename files / directories (deepest first, so parent renames don't break child paths).
const paths = new Set();
for (const rel of files) {
  const parts = rel.split("/");
  for (let i = 1; i <= parts.length; i++) paths.add(parts.slice(0, i).join("/"));
}
const renames = [...paths]
  .filter((p) => /canavo/i.test(path.posix.basename(p)) && p !== relSelf)
  .sort((a, b) => b.split("/").length - a.split("/").length);
for (const p of renames) {
  const to = path.posix.join(path.posix.dirname(p), path.posix.basename(p).replace(/CANAVO/g, upperIdent).replace(/Canavo/g, ident).replace(/canavo/gi, slug));
  console.log(`  rename ${p} -> ${to}`);
  if (!dryRun) fs.renameSync(path.join(ROOT, p), path.join(ROOT, to));
}

console.log(`
${dryRun ? "[dry run] would rebrand" : "Rebranded"} CANAVO -> "${name}"
  upper "${upper}" (identifier ${upperIdent}), title "${name}" (identifier ${ident}), slug "${slug}"
  tagline "${tagline}"
  ${replacements} replacement(s) in ${changedFiles} file(s), ${renames.length} rename(s)
  by form: ${Object.entries(perForm).map(([k, v]) => `${k}=${v}`).join(", ") || "-"}
Next: review the diff, replace logos/icons, run \`npm install\` (or npm ci), then build and test.
Existing databases keep their old names (canavo DB/roles): start fresh or rename them.`);
