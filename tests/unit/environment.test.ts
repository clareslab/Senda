import { describe, expect, it } from "vitest";

import { getEnvironmentIssues } from "../../worker/config";

const validEnvironment = {
  APP_ENV: "development",
  APP_BASE_URL: "https://mini-app.example.test",
  TELEGRAM_BOT_USERNAME: "test_bot",
  CORS_ALLOWED_ORIGINS: "https://mini-app.example.test",
  TELEGRAM_BOT_TOKEN: "123456789:TEST_ONLY_BOT_TOKEN",
  TELEGRAM_WEBHOOK_SECRET: "test-webhook-secret",
};

describe("validação do ambiente", () => {
  it("aceita a configuração de teste válida", () => {
    expect(getEnvironmentIssues(validEnvironment)).toEqual([]);
  });

  it("recusa variáveis obrigatórias ausentes", () => {
    const issues = getEnvironmentIssues({});

    expect(issues).toContain("APP_ENV deve ser development, staging ou production");
    expect(issues).toContain("APP_BASE_URL é obrigatória");
    expect(issues).toContain("TELEGRAM_BOT_TOKEN é obrigatório");
  });

  it("recusa placeholders em valores públicos e secretos", () => {
    const issues = getEnvironmentIssues({
      ...validEnvironment,
      APP_BASE_URL: "https://replace-with-mini-app.example",
      TELEGRAM_WEBHOOK_SECRET: "replace_with_random_secret",
    });

    expect(issues).toContain("APP_BASE_URL contém placeholder");
    expect(issues).toContain(
      "TELEGRAM_WEBHOOK_SECRET contém valor inválido ou placeholder",
    );
  });

  it("recusa HTTP público fora do desenvolvimento", () => {
    const issues = getEnvironmentIssues({
      ...validEnvironment,
      APP_ENV: "production",
      APP_BASE_URL: "http://app.senda-test.com",
      CORS_ALLOWED_ORIGINS: "http://app.senda-test.com",
    });

    expect(issues).toContain("APP_BASE_URL deve usar HTTPS fora do desenvolvimento");
    expect(issues).toContain(
      "Origem CORS deve usar HTTPS fora do desenvolvimento: http://app.senda-test.com",
    );
  });

  it("recusa CORS sem a origem pública do Mini App", () => {
    const issues = getEnvironmentIssues({
      ...validEnvironment,
      CORS_ALLOWED_ORIGINS: "https://outro.senda-test.com",
    });

    expect(issues).toContain(
      "CORS_ALLOWED_ORIGINS deve incluir a origem de APP_BASE_URL",
    );
  });
});
