import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const stylesPath = resolve(projectRoot, "src", "styles", "index.css");

const styles = readFileSync(stylesPath, "utf8");

test("o design system define a paleta institucional do Verde21", () => {
  for (const [token, color] of [
    ["--brand-sand", "#EFE8DC"],
    ["--brand-pine", "#1E4A3D"],
    ["--brand-pumpkin", "#F07A2B"],
  ]) {
    assert.ok(
      styles.includes(`${token}: ${color}`),
      `cor institucional ausente ou incorreta: ${token}`,
    );
  }
});

test("o design system mapeia a paleta em tokens semânticos", () => {
  for (const token of [
    "--color-surface",
    "--color-surface-elevated",
    "--color-surface-section",
    "--color-border",
    "--color-content",
    "--color-content-muted",
    "--color-content-subtle",
    "--color-accent",
    "--color-accent-content",
    "--color-link",
    "--color-brand-highlight",
    "--color-success",
    "--color-warning",
    "--color-danger",
  ]) {
    assert.ok(
      styles.includes(`${token}:`),
      `token ausente no design system: ${token}`,
    );
  }
});

test("a identidade visual mantém contraste e cores de estado distintas", () => {
  assert.match(styles, /color-scheme: light/);
  assert.match(styles, /--color-content: var\(--brand-pine\)/);
  assert.match(styles, /--color-accent-content: var\(--brand-sand\)/);
  assert.match(styles, /--color-danger: var\(--app-danger\)/);
});
