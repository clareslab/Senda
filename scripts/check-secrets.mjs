import { readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import process from "node:process";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";

const TELEGRAM_TOKEN_PATTERN = /\b\d{8,10}:[A-Za-z0-9_-]{30,}\b/g;
const SECRET_ASSIGNMENT_PATTERN =
  /(?:TELEGRAM_BOT_TOKEN|TELEGRAM_WEBHOOK_SECRET)\s*=\s*["']?([^\s"']+)/gi;
const PLACEHOLDER_PATTERN =
  /(replace|example|placeholder|changeme|your_|<[^>]+>|^<|exposed-token-value|test[-_]only|dummy)/i;

export function findSecretFindings(content, location = "content") {
  const findings = [];

  for (const match of content.matchAll(TELEGRAM_TOKEN_PATTERN)) {
    const line = content.slice(0, match.index).split("\n").length;
    findings.push({ type: "telegram_bot_token", location, line });
  }

  for (const match of content.matchAll(SECRET_ASSIGNMENT_PATTERN)) {
    if (!PLACEHOLDER_PATTERN.test(match[1])) {
      const line = content.slice(0, match.index).split("\n").length;
      findings.push({ type: "telegram_secret_assignment", location, line });
    }
  }

  return findings;
}

function runGit(argumentsList) {
  const result = spawnSync("git", argumentsList, {
    encoding: "utf8",
    maxBuffer: 20 * 1024 * 1024,
  });

  if (result.status !== 0) {
    throw new Error(result.stderr.trim() || "Falha ao executar Git.");
  }

  return result.stdout;
}

export function checkGitSecrets(repository = resolve(".")) {
  const findings = [];
  const files = runGit([
    "ls-files",
    "-z",
    "--cached",
    "--others",
    "--exclude-standard",
  ])
    .split("\0")
    .filter(Boolean);

  for (const file of files) {
    const path = resolve(repository, file);

    try {
      if (statSync(path).size > 5 * 1024 * 1024) {
        continue;
      }

      findings.push(...findSecretFindings(readFileSync(path, "utf8"), file));
    } catch {
      continue;
    }
  }

  const history = runGit(["log", "-p", "--all", "--no-ext-diff", "--no-color"]);
  findings.push(...findSecretFindings(history, "git-history"));

  return findings;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const findings = checkGitSecrets();

  if (findings.length > 0) {
    console.error("Possíveis segredos encontrados no Git:");
    for (const finding of findings) {
      console.error(`- ${finding.location}:${finding.line} (${finding.type})`);
    }
    process.exit(1);
  }

  console.log("Git verificado sem segredos conhecidos.");
}
