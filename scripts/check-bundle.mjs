import { readFileSync, readdirSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";

const SECRET_PATTERNS = [
  {
    type: "telegram_bot_token",
    pattern: /\b\d{8,10}:[A-Za-z0-9_-]{30,}\b/g,
  },
  {
    type: "worker_secret_identifier",
    pattern: /TELEGRAM_(?:BOT_TOKEN|WEBHOOK_SECRET)/g,
  },
];

export function findSecretFindings(content, location = "bundle") {
  const findings = [];

  for (const { type, pattern } of SECRET_PATTERNS) {
    pattern.lastIndex = 0;

    for (const match of content.matchAll(pattern)) {
      const line = content.slice(0, match.index).split("\n").length;
      findings.push({ type, location, line });
    }
  }

  return findings;
}

function collectFiles(directory) {
  const files = [];

  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);

    if (entry.isDirectory()) {
      files.push(...collectFiles(path));
    } else if ([".html", ".js", ".css"].includes(extname(entry.name))) {
      files.push(path);
    }
  }

  return files;
}

export function checkBundle(directory = resolve("dist")) {
  const findings = [];

  for (const file of collectFiles(directory)) {
    findings.push(...findSecretFindings(readFileSync(file, "utf8"), file));
  }

  return findings;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const findings = checkBundle();

  if (findings.length > 0) {
    console.error("Possíveis segredos encontrados no bundle:");
    for (const finding of findings) {
      console.error(`- ${finding.location}:${finding.line} (${finding.type})`);
    }
    process.exit(1);
  }

  console.log("Bundle verificado sem segredos do Worker.");
}
