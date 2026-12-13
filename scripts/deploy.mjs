import process from "node:process";

import {
  readDeployConfig,
  validateDeployConfig,
} from "./deploy-config.mjs";
import { runNpm } from "./run-npm.mjs";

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

function run(argumentsList) {
  const result = runNpm(argumentsList);

  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

run(["run", "verify"]);
run(["exec", "--", "wrangler", "deploy", "--env", environmentName]);
