import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import {
  checkSubmodules,
  formatCheckReport,
  parseCheckArgs,
} from "./submodule-check.mjs";

const DEPLOY_USAGE = [
  "Usage: pnpm run deploy [-- --allow-outdated-data]",
  "",
  "Verifies submodule freshness before building dist and publishing to gh-pages.",
  "",
  "Options:",
  "  --allow-outdated-data  Proceed with stale, dirty, or unreachable submodule data (requires explicit user override; never bypasses uninitialized submodules)",
  "  -h, --help             Show this help message",
  "",
  "Environment:",
  "  ALLOW_OUTDATED_DATA=1  Same effect as --allow-outdated-data",
].join("\n");

const DEFAULT_REPO_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  ".."
);

export const runPnpmStep = (args, cwd) => {
  const npmExecPath = process.env.npm_execpath;
  let result;

  if (npmExecPath && /\.(?:c|m)?js$/i.test(npmExecPath)) {
    result = spawnSync(process.execPath, [npmExecPath, ...args], {
      cwd,
      stdio: "inherit",
    });
  } else if (process.platform === "win32") {
    const command = ["pnpm", ...args].join(" ");
    result = spawnSync(command, {
      cwd,
      stdio: "inherit",
      shell: true,
    });
  } else {
    result = spawnSync("pnpm", args, {
      cwd,
      stdio: "inherit",
    });
  }

  if (result.error) {
    console.error(
      `Failed to run pnpm ${args.join(" ")}: ${result.error.message}`
    );
    return 1;
  }

  return result.status ?? 1;
};

export const runDeploy = ({
  argv = process.argv.slice(2),
  env = process.env,
  repoRoot = DEFAULT_REPO_ROOT,
  checkFn = checkSubmodules,
  runStep = runPnpmStep,
  log = console.log,
  errorLog = console.error,
} = {}) => {
  const { allowOutdatedData, help, unknownArgs } = parseCheckArgs(argv, env);

  if (help) {
    log(DEPLOY_USAGE);
    return 0;
  }

  if (unknownArgs.length > 0) {
    errorLog(
      `Unknown argument(s): ${unknownArgs.join(", ")}\n\n${DEPLOY_USAGE}`
    );
    return 1;
  }

  const checkResult = checkFn({ repoRoot, allowOutdatedData });
  const report = formatCheckReport(checkResult, { mode: "deploy" });

  if (!checkResult.ok) {
    errorLog(report);
    return 1;
  }

  log(report);

  const buildStatus = runStep(["vite:build"], repoRoot);
  if (buildStatus !== 0) {
    return buildStatus;
  }

  return runStep(["exec", "gh-pages", "-d", "dist"], repoRoot);
};

const isDirectExecution =
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectExecution) {
  process.exitCode = runDeploy();
}
