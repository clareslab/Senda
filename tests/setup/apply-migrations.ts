import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { beforeAll } from "vitest";

interface Migration {
  name: string;
  queries: string[];
}

beforeAll(async () => {
  const bindings = env as unknown as {
    DB: D1Database;
    TEST_MIGRATIONS: Migration[];
  };

  await applyD1Migrations(bindings.DB, bindings.TEST_MIGRATIONS);
});
