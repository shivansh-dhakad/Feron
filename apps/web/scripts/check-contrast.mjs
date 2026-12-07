#!/usr/bin/env node
// WCAG contrast check over src/styles/tokens.css. Fails (exit 1) if any required pair is below its threshold.
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../src/styles/tokens.css", import.meta.url), "utf8");
const darkStart = css.indexOf('[data-theme="dark"]');
const lightStart = css.indexOf('[data-theme="light"]');
const themes = { light: css.slice(lightStart, darkStart), dark: css.slice(darkStart) };

const tokens = (block) =>
  Object.fromEntries([...block.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})\b/g)].map((m) => [m[1], m[2]]));

const lum = (hex) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const ratio = (a, b) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

// [foreground, background, minimum ratio]. 4.5 = normal text, 3 = UI components / large text.
const pairs = [
  ["color-text", "color-bg", 4.5], ["color-text", "color-surface", 4.5],
  ["color-text-muted", "color-bg", 4.5], ["color-text-muted", "color-surface", 4.5],
  ["color-on-primary", "color-primary", 4.5], ["color-on-primary", "color-primary-hover", 4.5],
  ["color-link", "color-bg", 4.5], ["color-link", "color-surface", 4.5],
  ["color-success", "color-success-bg", 4.5], ["color-warning", "color-warning-bg", 4.5],
  ["color-danger", "color-danger-bg", 4.5], ["color-info", "color-info-bg", 4.5],
  ["color-success", "color-bg", 4.5], ["color-danger", "color-surface", 4.5],
  ["color-focus", "color-bg", 3], ["color-focus", "color-surface", 3],
  ["color-border-strong", "color-bg", 3], ["color-primary", "color-bg", 3],
  ["color-bg", "color-text", 4.5], // tooltip (inverted)
  ["color-bg", "color-danger", 4.5], // danger button text
];

let failed = 0;
for (const [name, block] of Object.entries(themes)) {
  const t = tokens(block);
  console.log(`\n${name} theme`);
  for (const [fg, bg, min] of pairs) {
    if (!t[fg] || !t[bg]) continue;
    const r = ratio(t[fg], t[bg]);
    const ok = r >= min;
    if (!ok) failed++;
    console.log(`  ${ok ? "pass" : "FAIL"}  ${r.toFixed(2).padStart(5)}  (min ${min})  ${fg} on ${bg}`);
  }
}
if (failed) { console.error(`\n${failed} pair(s) below threshold`); process.exit(1); }
console.log("\nAll checked pairs meet their thresholds.");
