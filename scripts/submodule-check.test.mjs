// @vitest-environment node
import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { runDeploy } from "./deploy.mjs";
import {
  buildCleanGitEnv,
  checkSingleSubmodule,
  checkSubmodules,
  classifyChangedFiles,
  extractEnumMemberReferences,
  findSubmoduleImports,
  formatCheckReport,
  parseCheckArgs,
  parseGitmodules,
  parseSeasonSummary,
  summarizeEnumChanges,
  summarizeSeasonChanges,
} from "./submodule-check.mjs";

const INITIAL_SEASON_INFO = `export const D2SeasonInfo: Record<number, {
  DLCName: string;
  seasonName: string;
  seasonTag: string;
  season: number;
  maxLevel: number;
  powerFloor: number;
  softCap: number;
  powerfulCap: number;
  pinnacleCap: number;
}> = {
  28: {
    DLCName: 'Renegades',
    seasonName: 'Lawless',
    seasonTag: 'lawless',
    season: 28,
    maxLevel: 50,
    powerFloor: 10,
    softCap: 200,
    powerfulCap: 500,
    pinnacleCap: 550,
  },
};

export const D2CalculatedSeason = 28;
`;

const INITIAL_ENUMS = `export const enum PlugCategoryHashes {
  CraftingPlugsFrameIdentifiers = 3425085882,
  CraftingPlugsWeaponsModsMemories = 2748073883,
  UnrelatedPlug = 1111111111,
}

export const enum BucketHashes {
  Engrams = 375726501,
  KineticWeapons = 1498876634,
}

export const enum ItemCategoryHashes {
  Engrams = 34,
}
`;

const SAMPLE_SRC_FILES = [
  {
    filePath: "src/constants.ts",
    content: `import {
  D2SeasonInfo,
  D2CalculatedSeason,
} from "./data/d2ai-module/d2-season-info";
export const info = D2SeasonInfo[D2CalculatedSeason];
`,
  },
  {
    filePath: "src/services/character-data/processors/engrams.ts",
    content: `import {
  BucketHashes,
  ItemCategoryHashes as Categories,
} from "../../../data/d2ai-module/generated-enums";
export const checks = [BucketHashes.Engrams, Categories.Engrams];
`,
  },
  {
    filePath: "src/services/items/crafting.ts",
    content: `import { PlugCategoryHashes } from "../../data/d2ai-module/generated-enums";
export const h = PlugCategoryHashes.CraftingPlugsFrameIdentifiers;
`,
  },
];

const gitOrThrow = (args, cwd) => {
  const res = spawnSync("git", args, {
    cwd,
    encoding: "utf8",
    env: buildCleanGitEnv(),
  });
  if (res.status !== 0) {
    throw new Error(
      `git ${args.join(" ")} failed in ${cwd}:\n${res.stderr || res.stdout}`
    );
  }
  return res.stdout.trim();
};

const commitFile = (repoDir, relativePath, content, message) => {
  const fullPath = path.join(repoDir, relativePath);
  mkdirSync(path.dirname(fullPath), { recursive: true });
  writeFileSync(fullPath, content, "utf8");
  gitOrThrow(["add", relativePath], repoDir);
  gitOrThrow(["commit", "-m", message], repoDir);
  return gitOrThrow(["rev-parse", "HEAD"], repoDir);
};

const tempDirs = [];

const makeTempDir = (prefix) => {
  const dir = mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
};

const createGitSubmoduleFixture = () => {
  const base = makeTempDir("dpb-submodule-test-");
  const upstreamDir = path.join(base, "upstream");
  const appDir = path.join(base, "app");

  mkdirSync(upstreamDir, { recursive: true });
  gitOrThrow(["init", "-b", "master"], upstreamDir);
  gitOrThrow(["config", "user.name", "Test User"], upstreamDir);
  gitOrThrow(["config", "user.email", "test@example.com"], upstreamDir);

  commitFile(
    upstreamDir,
    "d2-season-info.ts",
    INITIAL_SEASON_INFO,
    "init season"
  );
  commitFile(upstreamDir, "generated-enums.ts", INITIAL_ENUMS, "init enums");
  commitFile(
    upstreamDir,
    "source-info.ts",
    "export const Sources = {};\n",
    "init sources"
  );

  mkdirSync(appDir, { recursive: true });
  gitOrThrow(["init", "-b", "master"], appDir);
  gitOrThrow(["config", "user.name", "Test User"], appDir);
  gitOrThrow(["config", "user.email", "test@example.com"], appDir);

  for (const file of SAMPLE_SRC_FILES) {
    const dest = path.join(appDir, file.filePath);
    mkdirSync(path.dirname(dest), { recursive: true });
    writeFileSync(dest, file.content, "utf8");
  }
  gitOrThrow(["add", "src"], appDir);
  gitOrThrow(["commit", "-m", "initial app files"], appDir);

  gitOrThrow(
    [
      "-c",
      "protocol.file.allow=always",
      "submodule",
      "add",
      upstreamDir,
      "src/data/d2ai-module",
    ],
    appDir
  );
  gitOrThrow(["commit", "-m", "add d2ai-module submodule"], appDir);

  return { base, upstreamDir, appDir };
};

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    rmSync(dir, {
      recursive: true,
      force: true,
      maxRetries: 3,
      retryDelay: 50,
    });
  }
});

describe("parseCheckArgs", () => {
  it("defaults to false with no override flags or env", () => {
    expect(parseCheckArgs([], {})).toEqual({
      allowOutdatedData: false,
      help: false,
      unknownArgs: [],
    });
  });

  it("parses --allow-outdated-data with or without pnpm -- separator", () => {
    expect(parseCheckArgs(["--allow-outdated-data"], {})).toEqual({
      allowOutdatedData: true,
      help: false,
      unknownArgs: [],
    });
    expect(parseCheckArgs(["--", "--allow-outdated-data"], {})).toEqual({
      allowOutdatedData: true,
      help: false,
      unknownArgs: [],
    });
  });

  it("reads ALLOW_OUTDATED_DATA from environment", () => {
    expect(
      parseCheckArgs([], { ALLOW_OUTDATED_DATA: "1" }).allowOutdatedData
    ).toBe(true);
    expect(
      parseCheckArgs([], { ALLOW_OUTDATED_DATA: "TRUE" }).allowOutdatedData
    ).toBe(true);
    expect(
      parseCheckArgs([], { ALLOW_OUTDATED_DATA: "0" }).allowOutdatedData
    ).toBe(false);
  });

  it("parses help flags and collects unknown arguments", () => {
    expect(parseCheckArgs(["--help"], {}).help).toBe(true);
    expect(parseCheckArgs(["-h"], {}).help).toBe(true);
    expect(parseCheckArgs(["--bogus", "extra"], {}).unknownArgs).toEqual([
      "--bogus",
      "extra",
    ]);
  });
});

describe("parseGitmodules", () => {
  it("parses single, multiple, optional branch, and CRLF entries", () => {
    const content = [
      '[submodule "src/data/d2ai-module"]',
      "\tpath = src/data/d2ai-module",
      "\turl = git@github.com:DestinyItemManager/d2ai-module.git",
      '[submodule "vendor/other"]',
      "\tpath = vendor/other/",
      "\turl = git@github.com:org/other.git",
      "\tbranch = main",
    ].join("\r\n");

    expect(parseGitmodules(content)).toEqual([
      {
        name: "src/data/d2ai-module",
        path: "src/data/d2ai-module",
        url: "git@github.com:DestinyItemManager/d2ai-module.git",
      },
      {
        name: "vendor/other",
        path: "vendor/other",
        url: "git@github.com:org/other.git",
        branch: "main",
      },
    ]);
  });
});

describe("import discovery and change classification", () => {
  it("finds submodule imports and classifies changed files", () => {
    const imports = findSubmoduleImports(
      SAMPLE_SRC_FILES,
      "src/data/d2ai-module"
    );
    expect(imports).toEqual([
      { subpath: "d2-season-info", importedBy: ["src/constants.ts"] },
      {
        subpath: "generated-enums",
        importedBy: [
          "src/services/character-data/processors/engrams.ts",
          "src/services/items/crafting.ts",
        ],
      },
    ]);

    const classified = classifyChangedFiles(
      ["d2-season-info.ts", "source-info.ts", "generated-enums.ts"],
      imports
    );
    expect(classified).toEqual({
      importedChanges: [
        { file: "d2-season-info.ts", importedBy: ["src/constants.ts"] },
        {
          file: "generated-enums.ts",
          importedBy: [
            "src/services/character-data/processors/engrams.ts",
            "src/services/items/crafting.ts",
          ],
        },
      ],
      unimportedChanges: ["source-info.ts"],
    });
  });
});

describe("semantic analyzers", () => {
  it("summarizes season bumps and power cap changes", () => {
    const updatedSeason = INITIAL_SEASON_INFO.replace(
      "export const D2CalculatedSeason = 28;",
      "export const D2CalculatedSeason = 29;"
    ).replace(
      "  28: {",
      `  29: {
    DLCName: 'Next Expansion',
    seasonName: 'New Season',
    seasonTag: 'new',
    season: 29,
    maxLevel: 50,
    powerFloor: 20,
    softCap: 250,
    powerfulCap: 550,
    pinnacleCap: 600,
  },
  28: {`
    );

    expect(parseSeasonSummary(INITIAL_SEASON_INFO)).toEqual({
      season: 28,
      dlcName: "Renegades",
      seasonName: "Lawless",
      powerFloor: 10,
      softCap: 200,
      powerfulCap: 500,
      pinnacleCap: 550,
    });

    expect(summarizeSeasonChanges(INITIAL_SEASON_INFO, updatedSeason)).toEqual([
      "Season changed: 28 (Lawless) -> 29 (New Season)",
      "powerFloor: 10 -> 20",
      "softCap: 200 -> 250",
      "powerfulCap: 500 -> 550",
      "pinnacleCap: 550 -> 600",
    ]);

    const metadataOnly = INITIAL_SEASON_INFO.replace(
      "seasonTag: 'lawless',",
      "seasonTag: 'lawless-updated',"
    );
    expect(summarizeSeasonChanges(INITIAL_SEASON_INFO, metadataOnly)).toEqual([
      "D2CalculatedSeason and active season power caps unchanged (other season metadata changed)",
    ]);
  });

  it("tracks referenced enum values including aliases", () => {
    const refs = extractEnumMemberReferences(
      SAMPLE_SRC_FILES,
      "src/data/d2ai-module"
    );
    expect(refs).toEqual([
      {
        enumName: "BucketHashes",
        memberName: "Engrams",
        importedBy: "src/services/character-data/processors/engrams.ts",
      },
      {
        enumName: "ItemCategoryHashes",
        memberName: "Engrams",
        importedBy: "src/services/character-data/processors/engrams.ts",
      },
      {
        enumName: "PlugCategoryHashes",
        memberName: "CraftingPlugsFrameIdentifiers",
        importedBy: "src/services/items/crafting.ts",
      },
    ]);

    const unrelatedChange = INITIAL_ENUMS.replace(
      "UnrelatedPlug = 1111111111,",
      "UnrelatedPlug = 1111111111,\n  BrandNewPlug = 2222222222,"
    );
    expect(summarizeEnumChanges(INITIAL_ENUMS, unrelatedChange, refs)).toEqual([
      "All 3 app-referenced enum values unchanged",
    ]);

    const breakingChange = INITIAL_ENUMS.replace(
      "CraftingPlugsFrameIdentifiers = 3425085882,",
      "CraftingPlugsFrameIdentifiers = 9999999999,"
    ).replace("  Engrams = 34,\n", "");
    expect(summarizeEnumChanges(INITIAL_ENUMS, breakingChange, refs)).toEqual([
      "ItemCategoryHashes.Engrams: removed (was 34)",
      "PlugCategoryHashes.CraftingPlugsFrameIdentifiers: 3425085882 -> 9999999999",
    ]);
  });
});

describe("formatCheckReport", () => {
  it("formats override warning, SSH hints, and non-overridable uninitialized errors", () => {
    const overriddenText = formatCheckReport(
      {
        ok: true,
        overridden: true,
        results: [
          {
            path: "src/data/d2ai-module",
            ok: true,
            overridden: true,
            issues: [
              {
                code: "remote-unreachable",
                overridable: true,
                message:
                  "Could not query upstream git@github.com:org/repo.git.",
                sshHint:
                  "Check your SSH key / pending 1Password approval prompt and retry.",
              },
            ],
            details: null,
          },
        ],
      },
      { mode: "deploy" }
    );

    expect(overriddenText).toContain(
      "WARNING: Proceeding with out-of-date/unverified"
    );
    expect(overriddenText).toContain("1Password approval");

    const uninitText = formatCheckReport(
      {
        ok: false,
        overridden: false,
        results: [
          {
            path: "src/data/d2ai-module",
            ok: false,
            overridden: false,
            issues: [
              {
                code: "uninitialized",
                overridable: false,
                message: "Submodule src/data/d2ai-module is not initialized.",
              },
            ],
            details: null,
          },
        ],
      },
      { mode: "deploy" }
    );

    expect(uninitText).toContain("git submodule update --init");
    expect(uninitText).not.toContain("--allow-outdated-data");
  });
});

describe("checkSubmodules (local git integration)", () => {
  it("passes when submodule matches upstream", () => {
    const { appDir } = createGitSubmoduleFixture();
    const res = checkSubmodules({ repoRoot: appDir });

    expect(res.ok).toBe(true);
    expect(res.overridden).toBe(false);
    expect(res.results[0].issues).toEqual([]);
    expect(formatCheckReport(res)).toContain("is up to date");
  });

  it("blocks and reports season/power-cap changes without modifying submodule HEAD", () => {
    const { upstreamDir, appDir } = createGitSubmoduleFixture();
    const subDir = path.join(appDir, "src/data/d2ai-module");
    const beforeHead = gitOrThrow(["rev-parse", "HEAD"], subDir);

    const updatedSeason = INITIAL_SEASON_INFO.replace(
      "export const D2CalculatedSeason = 28;",
      "export const D2CalculatedSeason = 29;"
    ).replace(
      "  28: {",
      `  29: {
    DLCName: 'Apollo',
    seasonName: 'Frontiers',
    seasonTag: 'frontiers',
    season: 29,
    maxLevel: 50,
    powerFloor: 10,
    softCap: 220,
    powerfulCap: 520,
    pinnacleCap: 600,
  },
  28: {`
    );
    commitFile(
      upstreamDir,
      "d2-season-info.ts",
      updatedSeason,
      "season 29 caps"
    );

    const res = checkSubmodules({ repoRoot: appDir });
    const afterHead = gitOrThrow(["rev-parse", "HEAD"], subDir);

    expect(afterHead).toBe(beforeHead);
    expect(res.ok).toBe(false);
    expect(res.results[0].issues.map((i) => i.code)).toContain("behind");
    expect(res.results[0].details.significant).toBe(true);
    expect(res.results[0].details.importedChanges).toEqual([
      { file: "d2-season-info.ts", importedBy: ["src/constants.ts"] },
    ]);
    expect(res.results[0].details.seasonSummary).toContain(
      "Season changed: 28 (Lawless) -> 29 (Frontiers)"
    );
    expect(res.results[0].details.seasonSummary).toContain(
      "pinnacleCap: 550 -> 600"
    );

    const report = formatCheckReport(res, { mode: "deploy" });
    expect(report).toContain("src/constants.ts");
    expect(report).toContain("--allow-outdated-data");
  });

  it("distinguishes unchanged vs changed referenced enum values", () => {
    const { upstreamDir, appDir } = createGitSubmoduleFixture();
    const onlyUnrelated = INITIAL_ENUMS.replace(
      "UnrelatedPlug = 1111111111,",
      "UnrelatedPlug = 1111111111,\n  ExtraPlug = 3333333333,"
    );
    commitFile(
      upstreamDir,
      "generated-enums.ts",
      onlyUnrelated,
      "add unrelated enum"
    );

    const firstRes = checkSubmodules({ repoRoot: appDir });
    expect(firstRes.ok).toBe(false);
    expect(firstRes.results[0].details.significant).toBe(true);
    expect(firstRes.results[0].details.enumSummary).toEqual([
      "All 3 app-referenced enum values unchanged",
    ]);

    const changedReferenced = onlyUnrelated.replace(
      "CraftingPlugsFrameIdentifiers = 3425085882,",
      "CraftingPlugsFrameIdentifiers = 4242424242,"
    );
    commitFile(
      upstreamDir,
      "generated-enums.ts",
      changedReferenced,
      "change crafting hash"
    );

    const secondRes = checkSubmodules({ repoRoot: appDir });
    expect(secondRes.results[0].details.enumSummary).toEqual([
      "PlugCategoryHashes.CraftingPlugsFrameIdentifiers: 3425085882 -> 4242424242",
    ]);
  });

  it("marks unimported-only updates as non-significant while still gating by default", () => {
    const { upstreamDir, appDir } = createGitSubmoduleFixture();
    commitFile(
      upstreamDir,
      "source-info.ts",
      "export const Sources = { newSource: 1 };\n",
      "update source-info"
    );

    const blocked = checkSubmodules({ repoRoot: appDir });
    expect(blocked.ok).toBe(false);
    expect(blocked.results[0].details.significant).toBe(false);
    expect(blocked.results[0].details.unimportedChanges).toEqual([
      "source-info.ts",
    ]);

    const overridden = checkSubmodules({
      repoRoot: appDir,
      allowOutdatedData: true,
    });
    expect(overridden.ok).toBe(true);
    expect(overridden.overridden).toBe(true);
    expect(formatCheckReport(overridden, { mode: "deploy" })).toContain(
      "No app-imported files changed."
    );
  });

  it("blocks uninitialized submodules even with allowOutdatedData", () => {
    const { appDir } = createGitSubmoduleFixture();
    gitOrThrow(["submodule", "deinit", "-f", "src/data/d2ai-module"], appDir);

    const withoutOverride = checkSubmodules({ repoRoot: appDir });
    const withOverride = checkSubmodules({
      repoRoot: appDir,
      allowOutdatedData: true,
    });

    expect(withoutOverride.ok).toBe(false);
    expect(withoutOverride.results[0].issues[0].code).toBe("uninitialized");
    expect(withOverride.ok).toBe(false);
    expect(withOverride.overridden).toBe(false);
  });

  it("detects dirty submodule working trees and allows override", () => {
    const { appDir } = createGitSubmoduleFixture();
    const subFile = path.join(appDir, "src/data/d2ai-module/source-info.ts");
    writeFileSync(
      subFile,
      `${readFileSync(subFile, "utf8")}// local edit\n`,
      "utf8"
    );

    const blocked = checkSubmodules({ repoRoot: appDir });
    expect(blocked.ok).toBe(false);
    expect(blocked.results[0].issues.map((i) => i.code)).toContain("dirty");

    const overridden = checkSubmodules({
      repoRoot: appDir,
      allowOutdatedData: true,
    });
    expect(overridden.ok).toBe(true);
    expect(overridden.overridden).toBe(true);
  });

  it("detects commit mismatch between superproject HEAD and submodule checkout", () => {
    const { upstreamDir, appDir } = createGitSubmoduleFixture();
    commitFile(
      upstreamDir,
      "source-info.ts",
      "export const Sources = { v2: true };\n",
      "upstream v2"
    );

    const subDir = path.join(appDir, "src/data/d2ai-module");
    gitOrThrow(["fetch", "origin", "master"], subDir);
    gitOrThrow(["checkout", "FETCH_HEAD"], subDir);

    const blocked = checkSubmodules({ repoRoot: appDir });
    expect(blocked.ok).toBe(false);
    expect(blocked.results[0].issues.map((i) => i.code)).toContain(
      "commit-mismatch"
    );

    const overridden = checkSubmodules({
      repoRoot: appDir,
      allowOutdatedData: true,
    });
    expect(overridden.ok).toBe(true);
  });

  it("reports unreachable remote and allows override", () => {
    const { base, appDir } = createGitSubmoduleFixture();
    const gitmodulesPath = path.join(appDir, ".gitmodules");
    const updated = readFileSync(gitmodulesPath, "utf8").replace(
      /url = .+/,
      `url = ${path.join(base, "missing-upstream-repo")}`
    );
    writeFileSync(gitmodulesPath, updated, "utf8");

    const blocked = checkSubmodules({ repoRoot: appDir });
    expect(blocked.ok).toBe(false);
    expect(blocked.results[0].issues.map((i) => i.code)).toContain(
      "remote-unreachable"
    );

    const overridden = checkSubmodules({
      repoRoot: appDir,
      allowOutdatedData: true,
    });
    expect(overridden.ok).toBe(true);
    expect(overridden.overridden).toBe(true);
  });

  it("detects upstream renames of imported files via --no-renames", () => {
    const { upstreamDir, appDir } = createGitSubmoduleFixture();
    gitOrThrow(
      ["mv", "d2-season-info.ts", "season-info-renamed.ts"],
      upstreamDir
    );
    gitOrThrow(["commit", "-m", "rename season info"], upstreamDir);

    const res = checkSubmodules({ repoRoot: appDir });
    expect(res.ok).toBe(false);
    expect(res.results[0].details.significant).toBe(true);
    expect(res.results[0].details.importedChanges).toEqual([
      { file: "d2-season-info.ts", importedBy: ["src/constants.ts"] },
    ]);
    expect(res.results[0].details.seasonSummary).toEqual([
      "d2-season-info.ts was removed or renamed upstream",
    ]);
  });

  it("blocks missing or malformed .gitmodules even with allowOutdatedData", () => {
    const emptyRepo = makeTempDir("dpb-no-gitmodules-");
    const missingRes = checkSubmodules({
      repoRoot: emptyRepo,
      allowOutdatedData: true,
    });
    expect(missingRes.ok).toBe(false);
    expect(missingRes.overridden).toBe(false);
    expect(missingRes.results[0].issues[0].code).toBe("missing-config");

    writeFileSync(
      path.join(emptyRepo, ".gitmodules"),
      '[submodule "src/data/d2ai-module"]\n\tpath = src/data/d2ai-module\n',
      "utf8"
    );
    const malformedRes = checkSubmodules({
      repoRoot: emptyRepo,
      allowOutdatedData: true,
    });
    expect(malformedRes.ok).toBe(false);
    expect(malformedRes.overridden).toBe(false);
    expect(malformedRes.results[0].issues[0].code).toBe("missing-config");
  });
});

describe("git env and edge-case failure handling", () => {
  it("strips repo-local git env vars while preserving SSH_AUTH_SOCK and PATH", () => {
    const cleaned = buildCleanGitEnv({
      PATH: "/usr/bin",
      SSH_AUTH_SOCK: "/tmp/ssh.sock",
      GIT_INDEX_FILE: "/repo/.git/index.lock",
      GIT_DIR: "/repo/.git",
      GIT_WORK_TREE: "/repo",
      GIT_COMMON_DIR: "/repo/.git",
      GIT_OBJECT_DIRECTORY: "/repo/.git/objects",
      GIT_PREFIX: "subdir/",
    });

    expect(cleaned.PATH).toBe("/usr/bin");
    expect(cleaned.SSH_AUTH_SOCK).toBe("/tmp/ssh.sock");
    expect(cleaned.GIT_TERMINAL_PROMPT).toBe("0");
    expect(cleaned.GIT_INDEX_FILE).toBeUndefined();
    expect(cleaned.GIT_DIR).toBeUndefined();
    expect(cleaned.GIT_WORK_TREE).toBeUndefined();
    expect(cleaned.GIT_COMMON_DIR).toBeUndefined();
    expect(cleaned.GIT_OBJECT_DIRECTORY).toBeUndefined();
    expect(cleaned.GIT_PREFIX).toBeUndefined();
  });

  it("blocks when submodule HEAD cannot be resolved even with allowOutdatedData", () => {
    const repoRoot = makeTempDir("dpb-invalid-head-");
    const subDir = path.join(repoRoot, "src/data/d2ai-module");
    mkdirSync(subDir, { recursive: true });
    writeFileSync(path.join(subDir, ".git"), "gitdir: ../../.git/modules/x\n");

    const stubGit = (args) => {
      if (args[0] === "submodule" && args[1] === "status") {
        return {
          status: 0,
          stdout:
            " 01b7c5a1164e886597435a5da3194c88670d472c src/data/d2ai-module",
          stderr: "",
          error: null,
        };
      }
      if (args[0] === "rev-parse" && args[1] === "HEAD") {
        return {
          status: 128,
          stdout: "",
          stderr: "fatal: ambiguous argument 'HEAD'",
          error: null,
        };
      }
      throw new Error(`Unexpected git call: ${args.join(" ")}`);
    };

    const res = checkSingleSubmodule({
      repoRoot,
      submodule: {
        name: "src/data/d2ai-module",
        path: "src/data/d2ai-module",
        url: "git@github.com:DestinyItemManager/d2ai-module.git",
      },
      sourceFiles: SAMPLE_SRC_FILES,
      allowOutdatedData: true,
      gitRunner: stubGit,
    });

    expect(res.ok).toBe(false);
    expect(res.overridden).toBe(false);
    expect(res.issues.map((i) => i.code)).toEqual(["invalid-head"]);
  });

  it("treats failed git status as an overridable issue rather than clean", () => {
    const repoRoot = makeTempDir("dpb-status-err-");
    const subDir = path.join(repoRoot, "src/data/d2ai-module");
    mkdirSync(subDir, { recursive: true });
    writeFileSync(path.join(subDir, ".git"), "gitdir: ../../.git/modules/x\n");
    const sha = "01b7c5a1164e886597435a5da3194c88670d472c";

    const stubGit = (args) => {
      if (args[0] === "submodule" && args[1] === "status") {
        return {
          status: 0,
          stdout: ` ${sha} src/data/d2ai-module`,
          stderr: "",
          error: null,
        };
      }
      if (args[0] === "rev-parse" && args[1] === "HEAD") {
        return { status: 0, stdout: `${sha}\n`, stderr: "", error: null };
      }
      if (args[0] === "log") {
        return { status: 0, stdout: "2026-08-08\n", stderr: "", error: null };
      }
      if (args[0] === "ls-tree") {
        return {
          status: 0,
          stdout: `160000 commit ${sha}\tsrc/data/d2ai-module\n`,
          stderr: "",
          error: null,
        };
      }
      if (args[0] === "status" && args[1] === "--porcelain") {
        return {
          status: 128,
          stdout: "",
          stderr: "fatal: index file corrupt",
          error: null,
        };
      }
      if (args[0] === "ls-remote") {
        return { status: 0, stdout: `${sha}\tHEAD\n`, stderr: "", error: null };
      }
      throw new Error(`Unexpected git call: ${args.join(" ")}`);
    };

    const submodule = {
      name: "src/data/d2ai-module",
      path: "src/data/d2ai-module",
      url: "git@github.com:DestinyItemManager/d2ai-module.git",
    };

    const blocked = checkSingleSubmodule({
      repoRoot,
      submodule,
      sourceFiles: SAMPLE_SRC_FILES,
      allowOutdatedData: false,
      gitRunner: stubGit,
    });
    expect(blocked.ok).toBe(false);
    expect(blocked.issues.map((i) => i.code)).toEqual(["status-error"]);

    const overridden = checkSingleSubmodule({
      repoRoot,
      submodule,
      sourceFiles: SAMPLE_SRC_FILES,
      allowOutdatedData: true,
      gitRunner: stubGit,
    });
    expect(overridden.ok).toBe(true);
    expect(overridden.overridden).toBe(true);
  });
});

describe("runDeploy", () => {
  it("refuses to build or publish when submodule check fails", () => {
    const steps = [];
    const errors = [];

    const code = runDeploy({
      argv: [],
      env: {},
      repoRoot: "/repo",
      checkFn: () => ({
        ok: false,
        overridden: false,
        results: [
          {
            path: "src/data/d2ai-module",
            ok: false,
            overridden: false,
            issues: [
              {
                code: "behind",
                overridable: true,
                message: "Submodule is behind.",
              },
            ],
            details: null,
          },
        ],
      }),
      runStep: (args) => {
        steps.push(args);
        return 0;
      },
      log: () => {},
      errorLog: (msg) => errors.push(msg),
    });

    expect(code).toBe(1);
    expect(steps).toEqual([]);
    expect(errors.join("\n")).toContain("--allow-outdated-data");
  });

  it("runs vite:build then gh-pages when check passes", () => {
    const steps = [];
    const logs = [];

    const code = runDeploy({
      argv: [],
      env: {},
      repoRoot: "/repo",
      checkFn: ({ allowOutdatedData }) => {
        expect(allowOutdatedData).toBe(false);
        return {
          ok: true,
          overridden: false,
          results: [
            {
              path: "src/data/d2ai-module",
              localSha: "01b7c5a1164e886597435a5da3194c88670d472c",
              localDate: "2026-08-08",
              ok: true,
              overridden: false,
              issues: [],
              details: null,
            },
          ],
        };
      },
      runStep: (args) => {
        steps.push(args);
        return 0;
      },
      log: (msg) => logs.push(msg),
      errorLog: () => {},
    });

    expect(code).toBe(0);
    expect(steps).toEqual([["vite:build"], ["exec", "gh-pages", "-d", "dist"]]);
    expect(logs.join("\n")).toContain("is up to date");
  });

  it("passes allowOutdatedData from CLI flags or env without forwarding flags", () => {
    for (const [argv, env] of [
      [["--allow-outdated-data"], {}],
      [["--", "--allow-outdated-data"], {}],
      [[], { ALLOW_OUTDATED_DATA: "1" }],
    ]) {
      const steps = [];
      let receivedOverride = null;

      const code = runDeploy({
        argv,
        env,
        repoRoot: "/repo",
        checkFn: ({ allowOutdatedData }) => {
          receivedOverride = allowOutdatedData;
          return {
            ok: true,
            overridden: true,
            results: [
              {
                path: "src/data/d2ai-module",
                ok: true,
                overridden: true,
                issues: [
                  {
                    code: "behind",
                    overridable: true,
                    message: "Submodule is behind.",
                  },
                ],
                details: null,
              },
            ],
          };
        },
        runStep: (args) => {
          steps.push(args);
          return 0;
        },
        log: () => {},
        errorLog: () => {},
      });

      expect(code).toBe(0);
      expect(receivedOverride).toBe(true);
      expect(steps).toEqual([
        ["vite:build"],
        ["exec", "gh-pages", "-d", "dist"],
      ]);
    }
  });

  it("stops before gh-pages if vite:build fails", () => {
    const steps = [];

    const code = runDeploy({
      argv: [],
      env: {},
      repoRoot: "/repo",
      checkFn: () => ({
        ok: true,
        overridden: false,
        results: [
          {
            path: "src/data/d2ai-module",
            localSha: "01b7c5a",
            ok: true,
            overridden: false,
            issues: [],
            details: null,
          },
        ],
      }),
      runStep: (args) => {
        steps.push(args);
        return 2;
      },
      log: () => {},
      errorLog: () => {},
    });

    expect(code).toBe(2);
    expect(steps).toEqual([["vite:build"]]);
  });

  it("fails fast on unknown arguments without running check or deploy", () => {
    let checked = false;
    const steps = [];
    const errors = [];

    const code = runDeploy({
      argv: ["--unknown-flag"],
      env: {},
      repoRoot: "/repo",
      checkFn: () => {
        checked = true;
        return { ok: true, overridden: false, results: [] };
      },
      runStep: (args) => {
        steps.push(args);
        return 0;
      },
      log: () => {},
      errorLog: (msg) => errors.push(msg),
    });

    expect(code).toBe(1);
    expect(checked).toBe(false);
    expect(steps).toEqual([]);
    expect(errors.join("\n")).toContain("--unknown-flag");
  });
});
