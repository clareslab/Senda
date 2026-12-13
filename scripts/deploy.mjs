import process from "node:process";

import {
  readDeployConfig,
  validateDeployConfig,
} from "./deploy-config.mjs";

const environmentName = process.argv[2];

if (!environmentName) {
  console.error(
    "Informe o ambiente: npm run deploy -- development|staging|production",
  );
  process.exit(1);
}

const issues = validateDeployConfig(
  readDeployConfig(process.argv[3]),
  environmentName,
);

if (issues.length > 0) {
  console.error("Deploy bloqueado por configuração inválida:");
  for (const issue of issues) {
    console.error(`- ${issue}`);
  }
  process.exit(1);
}

const npmCommand = process.platform === "win32" ? "npm.cmd" : "npm";

function run(argumentsList) {
  const result = process.spawnSync(npmCommand, argumentsList, {
    stdio: "inherit",
  });

  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

run(["run", "verify"]);
run(["exec", "--", "wrangler", "deploy", "--env", environmentName]);
