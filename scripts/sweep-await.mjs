// One-shot codemod to add `await` in front of every `db.x.y(` call.
// Runs after the db.ts module was rewritten to async (libSQL).
//
// Strategy:
//   1. Walk every .ts / .tsx file under src/
//   2. Find every `db.<word>.<word>(` not already preceded by `await ` or `.`
//   3. Insert `await ` before it
//   4. For chained calls like `db.x.y(...).z(...)`, wrap the whole `db.x.y(...)` in parens
//      so the chain still parses, then `await (db.x.y(...)).z(...)`.
//
// We do NOT touch:
//   - db.ts itself (already async internally)
//   - seed.ts (uses raw libSQL client, not the db namespace)
//
// After running this, run `tsc --noEmit` and fix any remaining errors by hand.

import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const SRC = path.join(ROOT, "src");

const SKIP = new Set([
  path.join(SRC, "lib", "db.ts"),
  path.join(SRC, "lib", "seed.ts"),
]);

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "node_modules" || entry.name === ".next") continue;
      walk(p, out);
    } else if (entry.isFile() && (p.endsWith(".ts") || p.endsWith(".tsx"))) {
      out.push(p);
    }
  }
  return out;
}

// Match a complete `db.NAMESPACE.METHOD(...balanced...)` call.
// Captures the position so we can decide whether to wrap in parens or not.
function findDbCalls(src) {
  const results = [];
  const re = /\bdb\.([a-zA-Z_$][\w$]*)\.([a-zA-Z_$][\w$]*)\s*\(/g;
  let m;
  while ((m = re.exec(src)) !== null) {
    const start = m.index;
    const openParen = m.index + m[0].length - 1;
    // Walk to find the matching close paren, respecting string literals and nested parens.
    let i = openParen + 1;
    let depth = 1;
    let inStr = null;
    while (i < src.length && depth > 0) {
      const ch = src[i];
      if (inStr) {
        if (ch === "\\") { i += 2; continue; }
        if (ch === inStr) { inStr = null; i++; continue; }
        i++; continue;
      }
      if (ch === "'" || ch === '"' || ch === "`") { inStr = ch; i++; continue; }
      if (ch === "(") { depth++; i++; continue; }
      if (ch === ")") { depth--; i++; continue; }
      i++;
    }
    if (depth !== 0) continue; // unbalanced, skip
    const endParen = i - 1;
    results.push({ start, endParen, namespace: m[1], method: m[2] });
  }
  return results;
}

// Skip if already awaited or part of an object access path (e.g. `obj.db.x.y(`).
function alreadyAwaited(src, start) {
  // Check 6 chars before for `await ` (with space).
  const before = src.slice(Math.max(0, start - 6), start);
  if (before.endsWith("await ")) return true;
  // If preceded by `.`, this is `something.db.x.y(...)`, not our `db` global.
  const prevCh = src[start - 1];
  if (prevCh === ".") return true;
  return false;
}

let totalEdits = 0;
let touchedFiles = 0;
const files = walk(SRC);

for (const file of files) {
  if (SKIP.has(file)) continue;
  let src = fs.readFileSync(file, "utf8");
  const calls = findDbCalls(src);
  if (!calls.length) continue;

  // Process from the END so positions remain valid as we splice.
  let edits = 0;
  for (const call of [...calls].reverse()) {
    if (alreadyAwaited(src, call.start)) continue;
    // Check if next char after the closing paren is `.` — that means we chain on the result.
    let chained = false;
    let j = call.endParen + 1;
    while (j < src.length && /\s/.test(src[j])) j++;
    if (src[j] === ".") chained = true;

    if (chained) {
      // Wrap: db.x.y(...) -> (await db.x.y(...))
      src = src.slice(0, call.start) + "(await " + src.slice(call.start, call.endParen + 1) + ")" + src.slice(call.endParen + 1);
    } else {
      // Just prepend
      src = src.slice(0, call.start) + "await " + src.slice(call.start);
    }
    edits++;
  }

  if (edits > 0) {
    fs.writeFileSync(file, src);
    touchedFiles++;
    totalEdits += edits;
    console.log(`  ${path.relative(ROOT, file)}: +${edits}`);
  }
}

console.log(`\nDone. ${totalEdits} edits across ${touchedFiles} files.`);
