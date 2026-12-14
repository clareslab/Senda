import assert from "node:assert/strict";
import test from "node:test";

import {
  readDeployConfig,
  validateDeployConfig,
} from "../../scripts/deploy-config.mjs";

const validProductionConfig = {
  env: {
    production: {
      vars: {
        APP_ENV: "production",
        APP_BASE_URL: "https://app.senda-test.com",
        TELEGRAM_BOT_USERNAME: "senda_test_bot",
        CORS_ALLOWED_ORIGINS: "https://app.senda-test.com",
      },
      d1_databases: [
        {
          binding: "DB",
          database_name: "habit-app-production",
          database_id: "12345678-1234-1234-1234-123456789abc",
        },
      ],
    },
  },
};

test("bloqueia a configuração real enquanto houver placeholders", () => {
  const config = structuredClone(validProductionConfig);
  config.env.production.vars.APP_BASE_URL =
    "https://replace-with-production-mini-app.example";
  config.env.production.vars.CORS_ALLOWED_ORIGINS =
    "https://replace-with-production-mini-app.example";
  config.env.production.d1_databases[0].database_id =
    "00000000-0000-0000-0000-000000000000";

  const issues = validateDeployConfig(config, "production");

  assert.ok(issues.length > 0);
  assert.match(issues.join("\n"), /APP_BASE_URL/);
  assert.match(issues.join("\n"), /database_id/);
});

test("a configuração real do repositório não tem placeholders", () => {
  const config = readDeployConfig();

  for (const environment of ["development", "staging", "production"]) {
    assert.deepEqual(
      validateDeployConfig(config, environment),
      [],
      `ambiente ${environment} inválido`,
    );
  }
});

test("aceita uma configuração remota completa sem placeholders", () => {
  assert.deepEqual(
    validateDeployConfig(validProductionConfig, "production"),
    [],
  );
});

test("recusa secrets enviados como variables comuns", () => {
  const config = structuredClone(validProductionConfig);
  const botTokenName = ["TELEGRAM", "BOT", "TOKEN"].join("_");
  config.env.production.vars[botTokenName] = "123456789:exposed-token-value";

  const issues = validateDeployConfig(config, "production");

  assert.ok(issues.includes("TELEGRAM_BOT_TOKEN deve permanecer como secret do Cloudflare"));
});

test("recusa APP_BASE_URL sem HTTPS público", () => {
  const config = structuredClone(validProductionConfig);
  config.env.production.vars.APP_BASE_URL = "http://localhost:5173";

  const issues = validateDeployConfig(config, "production");

  assert.ok(issues.includes("APP_BASE_URL deve ser uma URL HTTPS pública sem placeholder"));
});
