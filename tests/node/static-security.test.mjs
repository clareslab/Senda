import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { findSecretFindings } from "../../scripts/check-bundle.mjs";
import { findSecretFindings as findGitSecretFindings } from "../../scripts/check-secrets.mjs";

const currentDirectory = dirname(fileURLToPath(import.meta.url));
const projectRoot = resolve(currentDirectory, "..", "..");

test("os assets estáticos declaram headers de segurança", () => {
  const headers = readFileSync(
    resolve(projectRoot, "public", "_headers"),
    "utf8",
  );

  assert.match(headers, /Content-Security-Policy:/);
  assert.match(headers, /frame-ancestors[^;]*https:\/\/web\.telegram\.org/);
  assert.match(headers, /X-Content-Type-Options: nosniff/);
  assert.match(headers, /Referrer-Policy: strict-origin-when-cross-origin/);
  assert.match(headers, /Permissions-Policy:/);
  assert.match(headers, /Strict-Transport-Security:/);
});

test("o scanner do bundle detecta tokens e identificadores de secret", () => {
  const syntheticToken = `${"123456789"}:${"A".repeat(35)}`;
  const botSecretName = ["TELEGRAM", "BOT", "TOKEN"].join("_");
  const findings = findSecretFindings(
    `const value = "${syntheticToken}"; ${botSecretName} = "${syntheticToken}";`,
  );

  assert.ok(findings.some((finding) => finding.type === "telegram_bot_token"));
  assert.ok(
    findings.some((finding) => finding.type === "worker_secret_identifier"),
  );
});

test("o scanner do Git detecta secrets atribuídos sem imprimir o valor", () => {
  const webhookSecretName = ["TELEGRAM", "WEBHOOK", "SECRET"].join("_");
  const findings = findGitSecretFindings(
    `${webhookSecretName}="real-secret-value-with-enough-entropy"`,
  );

  assert.equal(findings.length, 1);
  assert.equal(findings[0].type, "telegram_secret_assignment");
  assert.equal(findings[0].line, 1);
  assert.equal(JSON.stringify(findings).includes("real-secret-value"), false);
});

test("o scanner do Git aceita placeholders explícitos", () => {
  const webhookSecretName = ["TELEGRAM", "WEBHOOK", "SECRET"].join("_");
  assert.deepEqual(
    findGitSecretFindings(`${webhookSecretName}=replace_with_random_secret`),
    [],
  );
});
