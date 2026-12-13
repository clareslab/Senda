import process from "node:process";

import {
  readDeployConfig,
  validateDeployConfig,
} from "./deploy-config.mjs";

const environmentName = process.argv[2];

if (!environmentName) {
  console.error(
    "Informe o ambiente: npm run validate:deploy -- development|staging|production",
  );
  process.exit(1);
}

const issues = validateDeployConfig(
  readDeployConfig(process.argv[3]),
  environmentName,
);

if (issues.length > 0) {
  console.error("Configuração de deploy inválida:");
  for (const issue of issues) {
    console.error(`- ${issue}`);
  }
  process.exit(1);
}

console.log(`Configuração de deploy ${environmentName} validada.`);
