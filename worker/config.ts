import { ApiError } from "./lib/errors";

export type DeploymentEnvironment = "development" | "staging" | "production";

export interface AppEnvironment {
  APP_ENV: string;
  APP_BASE_URL: string;
  TELEGRAM_BOT_USERNAME: string;
  CORS_ALLOWED_ORIGINS: string;
  TELEGRAM_BOT_TOKEN: string;
  TELEGRAM_WEBHOOK_SECRET: string;
}

const PLACEHOLDER_PATTERN =
  /(replace|placeholder|changeme|your[_-]|example[_-]?(com|org|net)|<[^>]+>)/i;
const RESERVED_HOST_SUFFIXES = [".example", ".test", ".invalid", ".localhost"];
const BOT_USERNAME_PATTERN = /^[A-Za-z0-9_]{5,32}bot$/;

function isPlaceholder(value: string): boolean {
  return PLACEHOLDER_PATTERN.test(value);
}

function isValidOrigin(value: string): boolean {
  try {
    const url = new URL(value);
    return url.origin === value && !isPlaceholder(value);
  } catch {
    return false;
  }
}

function isValidPublicUrl(value: string): boolean {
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

export function getEnvironmentIssues(
  environment: Partial<AppEnvironment>,
): string[] {
  const issues: string[] = [];
  const deploymentEnvironment = environment.APP_ENV;

  if (
    deploymentEnvironment !== "development" &&
    deploymentEnvironment !== "staging" &&
    deploymentEnvironment !== "production"
  ) {
    issues.push("APP_ENV deve ser development, staging ou production");
  }

  if (!environment.APP_BASE_URL) {
    issues.push("APP_BASE_URL é obrigatória");
  } else {
    try {
      const appUrl = new URL(environment.APP_BASE_URL);

      if (deploymentEnvironment !== "development" && appUrl.protocol !== "https:") {
        issues.push("APP_BASE_URL deve usar HTTPS fora do desenvolvimento");
      }

      if (isPlaceholder(environment.APP_BASE_URL)) {
        issues.push("APP_BASE_URL contém placeholder");
      }
    } catch {
      issues.push("APP_BASE_URL deve ser uma URL absoluta");
    }
  }

  if (!environment.TELEGRAM_BOT_USERNAME) {
    issues.push("TELEGRAM_BOT_USERNAME é obrigatório");
  } else if (!BOT_USERNAME_PATTERN.test(environment.TELEGRAM_BOT_USERNAME)) {
    issues.push("TELEGRAM_BOT_USERNAME deve ser um username válido do bot");
  }

  if (!environment.CORS_ALLOWED_ORIGINS) {
    issues.push("CORS_ALLOWED_ORIGINS é obrigatório");
  } else {
    const origins = environment.CORS_ALLOWED_ORIGINS.split(",")
      .map((origin) => origin.trim())
      .filter(Boolean);

    if (origins.length === 0) {
      issues.push("CORS_ALLOWED_ORIGINS deve conter ao menos uma origem");
    }

    for (const origin of origins) {
      if (!isValidOrigin(origin)) {
        issues.push(`CORS_ALLOWED_ORIGINS contém origem inválida: ${origin}`);
        continue;
      }

      if (
        deploymentEnvironment !== "development" &&
        !isValidPublicUrl(origin)
      ) {
        issues.push(`Origem CORS deve usar HTTPS fora do desenvolvimento: ${origin}`);
      }
    }

    if (environment.APP_BASE_URL) {
      try {
        const appOrigin = new URL(environment.APP_BASE_URL).origin;

        if (!origins.includes(appOrigin)) {
          issues.push("CORS_ALLOWED_ORIGINS deve incluir a origem de APP_BASE_URL");
        }
      } catch {
        issues.push("APP_BASE_URL deve ser uma URL absoluta");
      }
    }
  }

  if (!environment.TELEGRAM_BOT_TOKEN) {
    issues.push("TELEGRAM_BOT_TOKEN é obrigatório");
  } else if (
    environment.TELEGRAM_BOT_TOKEN.length < 16 ||
    isPlaceholder(environment.TELEGRAM_BOT_TOKEN)
  ) {
    issues.push("TELEGRAM_BOT_TOKEN contém valor inválido ou placeholder");
  }

  if (!environment.TELEGRAM_WEBHOOK_SECRET) {
    issues.push("TELEGRAM_WEBHOOK_SECRET é obrigatório");
  } else if (
    environment.TELEGRAM_WEBHOOK_SECRET.length < 16 ||
    isPlaceholder(environment.TELEGRAM_WEBHOOK_SECRET)
  ) {
    issues.push(
      "TELEGRAM_WEBHOOK_SECRET contém valor inválido ou placeholder",
    );
  }

  return issues;
}

export function isValidEnvironment(
  environment: Partial<AppEnvironment>,
): boolean {
  return getEnvironmentIssues(environment).length === 0;
}

export function assertValidEnvironment(environment: Partial<AppEnvironment>): void {
  if (!isValidEnvironment(environment)) {
    throw new ApiError(
      500,
      "ENVIRONMENT_INVALID",
      "Configuração do ambiente inválida.",
    );
  }
}
