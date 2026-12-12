import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  checkSubmodules,
  formatCheckReport,
  parseCheckArgs,
} from "./submodule-check.mjs";

const USAGE = [
  "Usage: pnpm run check:submodule [-- --allow-outdated-data]",
  "",
  "Checks that git submodules match upstream and reports app-relevant changes.",
  "",
  "Options:",
  "  --allow-outdated-data  Exit 0 when submodule data is stale, dirty, or unreachable (never bypasses uninitialized submodules)",
  "  -h, --help             Show this help message",
  "",
  "Environment:",
  "  ALLOW_OUTDATED_DATA=1  Same effect as --allow-outdated-data",
].join("\n");

const main = () => {
  const { allowOutdatedData, help, unknownArgs } = parseCheckArgs(
    process.argv.slice(2),
    process.env
  );

  if (help) {
    console.log(USAGE);
    return 0;
  }

  if (unknownArgs.length > 0) {
    console.error(`Unknown argument(s): ${unknownArgs.join(", ")}\n\n${USAGE}`);
    return 1;
  }

  const repoRoot = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    ".."
  );
  const result = checkSubmodules({ repoRoot, allowOutdatedData });
  const report = formatCheckReport(result, { mode: "check" });

  if (result.ok) {
    console.log(report);
    return 0;
  }

  console.error(report);
  return 1;
};

process.exitCode = main();
