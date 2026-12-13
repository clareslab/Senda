import { spawnSync } from "node:child_process";
import process from "node:process";

export function runNpm(argumentsList, options = {}) {
  const npmExecPath = process.env.npm_execpath;
  const useNodeEntry =
    typeof npmExecPath === "string" && npmExecPath.endsWith(".js");

  if (useNodeEntry) {
    return spawnSync(process.execPath, [npmExecPath, ...argumentsList], {
      stdio: "inherit",
      ...options,
    });
  }

  const npmCommand = process.platform === "win32" ? "npm.cmd" : "npm";

  return spawnSync(npmCommand, argumentsList, {
    stdio: "inherit",
    shell: process.platform === "win32",
    ...options,
  });
}
