import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const stylesPath = resolve(projectRoot, "src", "styles", "index.css");

const styles = readFileSync(stylesPath, "utf8");

test("o design system define os tokens semânticos de superfície e conteúdo", () => {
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

test("o design system usa as variáveis de tema do Telegram", () => {
  for (const variable of [
    "--tg-theme-bg-color",
    "--tg-theme-secondary-bg-color",
    "--tg-theme-section-bg-color",
    "--tg-theme-header-bg-color",
    "--tg-theme-text-color",
    "--tg-theme-hint-color",
    "--tg-theme-subtitle-text-color",
    "--tg-theme-button-color",
    "--tg-theme-button-text-color",
    "--tg-theme-link-color",
  ]) {
    assert.ok(
      styles.includes(`var(${variable}`),
      `variável do Telegram ausente: ${variable}`,
    );
  }
});

test("o design system mantém contraste legível no modo escuro", () => {
  assert.match(styles, /@media \(prefers-color-scheme: dark\)/);
  assert.match(styles, /--color-success: var\(--app-success\)/);
  assert.match(styles, /--color-danger: var\(--app-danger\)/);
});
