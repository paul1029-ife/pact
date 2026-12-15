#!/usr/bin/env node
// Fails if raw colors or lengths appear outside src/styles/tokens.css.
// CSS @media conditions are exempt (custom properties can't be used there).
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = new URL("..", import.meta.url).pathname;
// Token files: the only places raw values may live.
const TOKEN_DIR = join(ROOT, "src/styles");
const COLOR = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab|lab|lch)\(/i;
const LENGTH = /(?<![\w-])-?\d*\.?\d+(?:px|rem|em|ch|vw|pt)\b/;
const NAMED = /:\s*(?:white|black)\b/i;

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* walk(path);
    else if (/\.(css|tsx?)$/.test(name)) yield path;
  }
}

const problems = [];
for (const file of walk(join(ROOT, "src"))) {
  if (file.startsWith(TOKEN_DIR)) continue;
  const css = file.endsWith(".css");
  readFileSync(file, "utf8")
    .split("\n")
    .forEach((line, i) => {
      const code = line.replace(/\/\*.*?\*\/|\/\/.*$/g, "");
      if (css && /^\s*@media/.test(code)) return;
      // In TS(X), only inspect style-ish contexts: style props and CSS-like strings.
      if (!css && !/style=|width=|height=|["'`][^"'`]*(?:#[0-9a-f]{3}|\d(?:px|rem|em))/i.test(code)) return;
      const hit = (COLOR.test(code) && "raw color") ||
        (NAMED.test(code) && css && "named color") ||
        (LENGTH.test(code) && "raw length");
      if (hit) problems.push(`${relative(ROOT, file)}:${i + 1}  ${hit}: ${line.trim()}`);
    });
}
if (problems.length) {
  console.error(`Design-token check failed (${problems.length}):\n` + problems.join("\n"));
  process.exit(1);
}
console.log("Design-token check passed: no raw colors or lengths outside src/styles/ token files.");
