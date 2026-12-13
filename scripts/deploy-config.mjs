import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { parse } from "smol-toml";

export const DEPLOY_ENVIRONMENTS = ["development", "staging", "production"];

const PLACEHOLDER_PATTERN =
  /(replace|placeholder|changeme|your[_-]|00000000-0000-0000-0000-000000000000)/i;
const RESERVED_HOST_SUFFIXES = [".example", ".test", ".invalid", ".localhost"];
const BOT_USERNAME_PATTERN = /^[A-Za-z0-9_]{5,32}bot$/;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isPlaceholder(value) {
  return PLACEHOLDER_PATTERN.test(value);
}

function isPublicHttpsUrl(value) {
  try {
    const url = new URL(value);
    const reservedHost = RESERVED_HOST_SUFFIXES.some((suffix) =>
      url.hostname.toLowerCase().endsWith(suffix),
    );

    return (
      url.protocol === "https:" &&
      !isPlaceholder(value) &&
      !reservedHost &&
      url.hostname !== "localhost"
    );
  } catch {
    return false;
  }
}

function isValidOrigin(value) {
  try {
    const url = new URL(value);
    return url.origin === value && !isPlaceholder(value);
  } catch {
    return false;
  }
}

export function validateDeployConfig(config, environmentName) {
  const issues = [];

  if (!DEPLOY_ENVIRONMENTS.includes(environmentName)) {
    issues.push(
      `Ambiente de deploy inválido: ${environmentName}. Use ${DEPLOY_ENVIRONMENTS.join(", ")}.`,
    );
    return issues;
  }

  const environment = config.env?.[environmentName];

  if (!environment) {
    issues.push(`wrangler.toml não contém [env.${environmentName}]`);
    return issues;
  }

  const variables = environment.vars ?? {};

  if (variables.APP_ENV !== environmentName) {
    issues.push(`APP_ENV deve ser ${environmentName}`);
  }

  if (!variables.APP_BASE_URL) {
    issues.push("APP_BASE_URL é obrigatória");
  } else if (!isPublicHttpsUrl(variables.APP_BASE_URL)) {
    issues.push("APP_BASE_URL deve ser uma URL HTTPS pública sem placeholder");
  }

  if (!variables.TELEGRAM_BOT_USERNAME) {
    issues.push("TELEGRAM_BOT_USERNAME é obrigatório");
  } else if (
    !BOT_USERNAME_PATTERN.test(variables.TELEGRAM_BOT_USERNAME) ||
    isPlaceholder(variables.TELEGRAM_BOT_USERNAME)
  ) {
    issues.push("TELEGRAM_BOT_USERNAME deve ser o username válido do bot");
  }

  const origins = (variables.CORS_ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  if (origins.length === 0) {
    issues.push("CORS_ALLOWED_ORIGINS deve conter ao menos uma origem");
  }

  for (const origin of origins) {
    if (!isValidOrigin(origin) || !isPublicHttpsUrl(origin)) {
      issues.push(`Origem CORS inválida ou insegura: ${origin}`);
    }
  }

  try {
    const appOrigin = new URL(variables.APP_BASE_URL).origin;

    if (!origins.includes(appOrigin)) {
      issues.push("CORS_ALLOWED_ORIGINS deve incluir a origem de APP_BASE_URL");
    }
  } catch {
    issues.push("APP_BASE_URL deve ser uma URL absoluta");
  }

  for (const secretName of [
    "TELEGRAM_BOT_TOKEN",
    "TELEGRAM_WEBHOOK_SECRET",
  ]) {
    if (secretName in variables) {
      issues.push(`${secretName} deve permanecer como secret do Cloudflare`);
    }
  }

  const databases = environment.d1_databases ?? [];
  const database = databases.find((item) => item.binding === "DB");

  if (!database) {
    issues.push("Binding D1 DB não configurado");
  } else {
    if (!database.database_name || isPlaceholder(database.database_name)) {
      issues.push("database_name do D1 é inválido ou contém placeholder");
    }

    if (
      !UUID_PATTERN.test(database.database_id ?? "") ||
      isPlaceholder(database.database_id ?? "")
    ) {
      issues.push("database_id do D1 é placeholder ou inválido");
    }
  }

  return issues;
}

export function getDeployDatabaseName(config, environmentName) {
  const databases = config.env?.[environmentName]?.d1_databases ?? [];
  const database = databases.find((item) => item.binding === "DB");

  return database?.database_name ?? null;
}

export function readDeployConfig(configPath) {
  const currentDirectory = dirname(fileURLToPath(import.meta.url));
  const resolvedPath = configPath
    ? resolve(configPath)
    : resolve(currentDirectory, "..", "wrangler.toml");

  return parse(readFileSync(resolvedPath, "utf8"));
}
