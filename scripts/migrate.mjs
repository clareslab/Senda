import process from "node:process";

import {
  getDeployDatabaseName,
  readDeployConfig,
  validateDeployConfig,
} from "./deploy-config.mjs";

const environmentName = process.argv[2];

if (!environmentName) {
  console.error(
    "Informe o ambiente: npm run db:migrate:remote -- development|staging|production",
  );
  process.exit(1);
}

const config = readDeployConfig(process.argv[3]);
const issues = validateDeployConfig(config, environmentName);

if (issues.length > 0) {
  console.error("Migration remota bloqueada por configuração inválida:");
  for (const issue of issues) {
    console.error(`- ${issue}`);
  }
  process.exit(1);
}

const databaseName = getDeployDatabaseName(config, environmentName);

if (!databaseName) {
  console.error("Binding D1 DB não configurado.");
  process.exit(1);
}

const npmCommand = process.platform === "win32" ? "npm.cmd" : "npm";
const result = process.spawnSync(
  npmCommand,
  [
    "exec",
    "--",
    "wrangler",
    "d1",
    "migrations",
    "apply",
    databaseName,
    "--remote",
    "--env",
    environmentName,
  ],
  { stdio: "inherit" },
);

process.exit(result.status ?? 1);
