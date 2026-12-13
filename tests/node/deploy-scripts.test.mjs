import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join, resolve } from "node:path";
import { test } from "node:test";

const projectRoot = resolve(import.meta.dirname, "..", "..");

const VALID_CONFIG = `
name = "habit-app"
main = "worker/index.ts"
compatibility_date = "2026-12-12"

[env.staging]
name = "habit-app-staging"

[env.staging.vars]
APP_ENV = "staging"
APP_BASE_URL = "https://habit-app-staging.verde21.workers.dev"
TELEGRAM_BOT_USERNAME = "Verde21bot"
CORS_ALLOWED_ORIGINS = "https://habit-app-staging.verde21.workers.dev"

[[env.staging.d1_databases]]
binding = "DB"
database_name = "habit-app-staging"
database_id = "11111111-2222-3333-4444-555555555555"
migrations_dir = "database/migrations"
`;

const INVALID_CONFIG = `
name = "habit-app"

[env.staging]
name = "habit-app-staging"

[env.staging.vars]
APP_ENV = "staging"
APP_BASE_URL = "https://replace-with-staging-mini-app.example"
TELEGRAM_BOT_USERNAME = "Verde21bot"
CORS_ALLOWED_ORIGINS = "https://replace-with-staging-mini-app.example"
`;

function createStubNpm(directory) {
  const markerPath = join(directory, "calls.log");
  const windowsStub = "@echo off\r\necho %* >> \"%SMOKE_MARKER%\"\r\nexit /b 0\r\n";
  const posixStub =
    "#!/bin/sh\necho \"$@\" >> \"$SMOKE_MARKER\"\nexit 0\n";

  writeFileSync(join(directory, "npm.cmd"), windowsStub, "utf8");
  writeFileSync(join(directory, "npm"), posixStub, { encoding: "utf8", mode: 0o755 });

  return markerPath;
}

function runScript(script, argumentsList, configContent) {
  const directory = mkdtempSync(join(tmpdir(), "deploy-scripts-"));
  const markerPath = createStubNpm(directory);
  const configPath = join(directory, "wrangler.toml");
  writeFileSync(configPath, configContent, "utf8");

  const environment = {
    ...process.env,
    PATH: `${directory}${delimiter}${process.env.PATH ?? ""}`,
    SMOKE_MARKER: markerPath,
  };

  delete environment.npm_execpath;

  const result = spawnSync(
    process.execPath,
    [join("scripts", script), ...argumentsList, configPath],
    {
      cwd: projectRoot,
      encoding: "utf8",
      env: environment,
    },
  );

  const calls = existsSync(markerPath) ? readFileSync(markerPath, "utf8") : "";

  return { result, calls };
}

test("deploy.mjs executa verificação e publica o ambiente informado", () => {
  const { result, calls } = runScript("deploy.mjs", ["staging"], VALID_CONFIG);

  assert.equal(result.status, 0, result.stderr);
  assert.match(calls, /run verify/);
  assert.match(calls, /wrangler deploy --env staging/);
});

test("migrate.mjs aplica as migrations no D1 do ambiente informado", () => {
  const { result, calls } = runScript("migrate.mjs", ["staging"], VALID_CONFIG);

  assert.equal(result.status, 0, result.stderr);
  assert.match(
    calls,
    /wrangler d1 migrations apply habit-app-staging --remote --env staging/,
  );
});

test("scripts recusam configuração com placeholders antes de executar comandos", () => {
  const deploy = runScript("deploy.mjs", ["staging"], INVALID_CONFIG);
  const migrate = runScript("migrate.mjs", ["staging"], INVALID_CONFIG);

  assert.equal(deploy.result.status, 1);
  assert.match(deploy.result.stderr, /bloqueado por configuração inválida/);
  assert.equal(deploy.calls, "");

  assert.equal(migrate.result.status, 1);
  assert.match(migrate.result.stderr, /Migration remota bloqueada/);
  assert.equal(migrate.calls, "");
});
