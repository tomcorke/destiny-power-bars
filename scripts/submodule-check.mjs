import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";

const SOURCE_EXTENSIONS = new Set([
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
]);

const SUBMODULE_FILE_EXTENSIONS = [
  "",
  ".ts",
  ".tsx",
  ".d.ts",
  ".js",
  ".mjs",
  ".cjs",
  ".json",
];

const MAX_DISPLAY_COMMITS = 10;
const MAX_DISPLAY_UNIMPORTED_FILES = 10;

const TRUE_ENV_VALUES = new Set(["1", "true", "yes"]);

export const REQUIRED_SUBMODULES = ["src/data/d2ai-module"];

const REPO_LOCAL_GIT_ENV_VARS = [
  "GIT_DIR",
  "GIT_WORK_TREE",
  "GIT_INDEX_FILE",
  "GIT_OBJECT_DIRECTORY",
  "GIT_ALTERNATE_OBJECT_DIRECTORIES",
  "GIT_COMMON_DIR",
  "GIT_PREFIX",
  "GIT_SUPER_PREFIX",
  "GIT_NAMESPACE",
  "GIT_SHALLOW_FILE",
  "GIT_GRAFT_FILE",
];

export const buildCleanGitEnv = (baseEnv = process.env) => {
  const cleanEnv = { ...baseEnv, GIT_TERMINAL_PROMPT: "0" };
  for (const key of REPO_LOCAL_GIT_ENV_VARS) {
    delete cleanEnv[key];
  }
  return cleanEnv;
};

const shortSha = (sha) => (sha ? sha.slice(0, 7) : "unknown");

const toPosixPath = (filePath) => filePath.split(path.sep).join("/");

const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const parseCheckArgs = (argv, env = {}) => {
  const envRaw = String(env.ALLOW_OUTDATED_DATA ?? "")
    .trim()
    .toLowerCase();
  let allowOutdatedData = TRUE_ENV_VALUES.has(envRaw);
  let help = false;
  const unknownArgs = [];

  for (const arg of argv) {
    if (arg === "--") {
      continue;
    }
    if (arg === "--allow-outdated-data") {
      allowOutdatedData = true;
    } else if (arg === "-h" || arg === "--help") {
      help = true;
    } else {
      unknownArgs.push(arg);
    }
  }

  return { allowOutdatedData, help, unknownArgs };
};

export const parseGitmodules = (content) => {
  const entries = [];
  let current = null;

  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#") || line.startsWith(";")) {
      continue;
    }

    const sectionMatch = line.match(/^\[submodule\s+"(.+)"\]$/);
    if (sectionMatch) {
      if (current && current.path && current.url) {
        entries.push(current);
      }
      current = { name: sectionMatch[1], path: "", url: "" };
      continue;
    }

    if (!current) {
      continue;
    }

    const kvMatch = line.match(/^([A-Za-z0-9_-]+)\s*=\s*(.+)$/);
    if (!kvMatch) {
      continue;
    }

    const [, key, value] = kvMatch;
    const trimmedValue = value.trim();
    if (key === "path") {
      current.path = toPosixPath(trimmedValue).replace(/\/+$/, "");
    } else if (key === "url") {
      current.url = trimmedValue;
    } else if (key === "branch") {
      current.branch = trimmedValue;
    }
  }

  if (current && current.path && current.url) {
    entries.push(current);
  }

  return entries;
};

export const readSourceFiles = (repoRoot, excludedPaths = []) => {
  const srcRoot = path.join(repoRoot, "src");
  if (!existsSync(srcRoot)) {
    return [];
  }

  const normalizedExcluded = excludedPaths.map((p) =>
    toPosixPath(p).replace(/^\/+|\/+$/g, "")
  );
  const files = [];

  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      const relPath = toPosixPath(path.relative(repoRoot, fullPath));

      if (
        normalizedExcluded.some(
          (excluded) =>
            relPath === excluded || relPath.startsWith(`${excluded}/`)
        )
      ) {
        continue;
      }

      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (
        entry.isFile() &&
        SOURCE_EXTENSIONS.has(path.extname(entry.name))
      ) {
        files.push({
          filePath: relPath,
          content: readFileSync(fullPath, "utf8"),
        });
      }
    }
  };

  walk(srcRoot);
  files.sort((a, b) => a.filePath.localeCompare(b.filePath));
  return files;
};

const extractModuleSpecifiers = (content) => {
  const specifiers = [];
  const patterns = [
    /\bfrom\s*["']([^"']+)["']/g,
    /(?:^|[;\r\n])\s*import\s*["']([^"']+)["']/g,
    /\bimport\s*\(\s*["']([^"']+)["']\s*\)/g,
  ];

  for (const pattern of patterns) {
    for (const match of content.matchAll(pattern)) {
      specifiers.push(match[1]);
    }
  }

  return specifiers;
};

const resolveSubmoduleSubpath = (filePath, specifier, normSubmodulePath) => {
  const normFile = toPosixPath(filePath);
  const dirName = path.posix.basename(normSubmodulePath);

  if (specifier.startsWith(".")) {
    const resolved = path.posix.normalize(
      path.posix.join(path.posix.dirname(normFile), specifier)
    );
    if (resolved.startsWith(`${normSubmodulePath}/`)) {
      return resolved.slice(normSubmodulePath.length + 1);
    }
    if (resolved === normSubmodulePath) {
      return "index";
    }
    return null;
  }

  if (specifier.startsWith(`${normSubmodulePath}/`)) {
    return specifier.slice(normSubmodulePath.length + 1);
  }

  const markerMatch = specifier.match(
    new RegExp(`(?:^|/)${escapeRegExp(dirName)}/(.+)$`)
  );
  return markerMatch ? markerMatch[1] : null;
};

export const findSubmoduleImports = (sourceFiles, submodulePath) => {
  const normSubmodulePath = toPosixPath(submodulePath).replace(
    /^\/+|\/+$/g,
    ""
  );
  const bySubpath = new Map();

  for (const { filePath, content } of sourceFiles) {
    for (const specifier of extractModuleSpecifiers(content)) {
      const subpath = resolveSubmoduleSubpath(
        filePath,
        specifier,
        normSubmodulePath
      );
      if (!subpath) {
        continue;
      }

      if (!bySubpath.has(subpath)) {
        bySubpath.set(subpath, new Set());
      }
      bySubpath.get(subpath).add(toPosixPath(filePath));
    }
  }

  return [...bySubpath.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([subpath, importers]) => ({
      subpath,
      importedBy: [...importers].sort(),
    }));
};

export const collectSubmoduleImports = (repoRoot, submodulePath) => {
  const sourceFiles = readSourceFiles(repoRoot, [submodulePath]);
  return findSubmoduleImports(sourceFiles, submodulePath);
};

const matchesSubpath = (changedFile, subpath) => {
  if (changedFile === subpath) {
    return true;
  }

  for (const ext of SUBMODULE_FILE_EXTENSIONS) {
    if (
      changedFile === `${subpath}${ext}` ||
      changedFile === `${subpath}/index${ext}`
    ) {
      return true;
    }
  }

  return false;
};

export const classifyChangedFiles = (changedFiles, imports) => {
  const importedChanges = [];
  const unimportedChanges = [];

  for (const rawFile of changedFiles) {
    const file = toPosixPath(rawFile).replace(/^\.\//, "");
    const importers = new Set();

    for (const entry of imports) {
      if (matchesSubpath(file, entry.subpath)) {
        for (const importer of entry.importedBy) {
          importers.add(importer);
        }
      }
    }

    if (importers.size > 0) {
      importedChanges.push({ file, importedBy: [...importers].sort() });
    } else {
      unimportedChanges.push(file);
    }
  }

  return { importedChanges, unimportedChanges };
};

const extractBalancedBlock = (content, openBraceIndex) => {
  let depth = 0;
  for (let i = openBraceIndex; i < content.length; i += 1) {
    const ch = content[i];
    if (ch === "{") {
      depth += 1;
    } else if (ch === "}") {
      depth -= 1;
      if (depth === 0) {
        return content.slice(openBraceIndex + 1, i);
      }
    }
  }
  return null;
};

const extractStringProperty = (block, propName) => {
  const doubleMatch = block.match(
    new RegExp(`\\b${propName}\\s*:\\s*"([^"]*)"`)
  );
  if (doubleMatch) {
    return doubleMatch[1];
  }
  const singleMatch = block.match(
    new RegExp(`\\b${propName}\\s*:\\s*'([^']*)'`)
  );
  return singleMatch ? singleMatch[1] : null;
};

const extractNumberProperty = (block, propName) => {
  const match = block.match(new RegExp(`\\b${propName}\\s*:\\s*(\\d+)`));
  return match ? Number(match[1]) : null;
};

export const parseSeasonSummary = (content) => {
  const seasonMatch = content.match(
    /export\s+const\s+D2CalculatedSeason\s*=\s*(\d+)\s*;/
  );
  if (!seasonMatch) {
    return null;
  }

  const season = Number(seasonMatch[1]);
  const infoStart = content.indexOf("D2SeasonInfo");
  if (infoStart === -1) {
    return null;
  }

  const entryPattern = new RegExp(`(?:^|\\n)\\s*${season}\\s*:\\s*\\{`);
  const entryMatch = entryPattern.exec(content.slice(infoStart));
  if (!entryMatch) {
    return null;
  }

  const openBraceIndex =
    infoStart + entryMatch.index + entryMatch[0].lastIndexOf("{");
  const block = extractBalancedBlock(content, openBraceIndex);
  if (!block) {
    return null;
  }

  const dlcName = extractStringProperty(block, "DLCName");
  const seasonName = extractStringProperty(block, "seasonName");
  const powerFloor = extractNumberProperty(block, "powerFloor");
  const softCap = extractNumberProperty(block, "softCap");
  const powerfulCap = extractNumberProperty(block, "powerfulCap");
  const pinnacleCap = extractNumberProperty(block, "pinnacleCap");

  if (
    seasonName === null ||
    powerFloor === null ||
    softCap === null ||
    powerfulCap === null ||
    pinnacleCap === null
  ) {
    return null;
  }

  return {
    season,
    dlcName: dlcName ?? "",
    seasonName,
    powerFloor,
    softCap,
    powerfulCap,
    pinnacleCap,
  };
};

export const summarizeSeasonChanges = (localContent, remoteContent) => {
  const local = parseSeasonSummary(localContent);
  const remote = parseSeasonSummary(remoteContent);

  if (!local || !remote) {
    return [
      "Could not parse season summary diff; inspect d2-season-info.ts manually",
    ];
  }

  const lines = [];
  if (
    local.season !== remote.season ||
    local.seasonName !== remote.seasonName
  ) {
    lines.push(
      `Season changed: ${local.season} (${local.seasonName}) -> ${remote.season} (${remote.seasonName})`
    );
  } else if (local.dlcName !== remote.dlcName) {
    lines.push(`DLCName changed: "${local.dlcName}" -> "${remote.dlcName}"`);
  }

  for (const field of ["powerFloor", "softCap", "powerfulCap", "pinnacleCap"]) {
    if (local[field] !== remote[field]) {
      lines.push(`${field}: ${local[field]} -> ${remote[field]}`);
    }
  }

  if (lines.length === 0) {
    lines.push(
      "D2CalculatedSeason and active season power caps unchanged (other season metadata changed)"
    );
  }

  return lines;
};

export const extractEnumMemberReferences = (
  sourceFiles,
  submodulePath,
  enumSubpath = "generated-enums"
) => {
  const normSubmodulePath = toPosixPath(submodulePath).replace(
    /^\/+|\/+$/g,
    ""
  );
  const seen = new Map();

  for (const { filePath, content } of sourceFiles) {
    const namedImportRe =
      /\bimport\s+(?:type\s+)?\{([\s\S]*?)\}\s*from\s*["']([^"']+)["']/g;
    const localToEnum = [];

    for (const match of content.matchAll(namedImportRe)) {
      const subpath = resolveSubmoduleSubpath(
        filePath,
        match[2],
        normSubmodulePath
      );
      if (!subpath || !matchesSubpath(`${enumSubpath}.ts`, subpath)) {
        continue;
      }

      for (const part of match[1].split(",")) {
        const cleaned = part.replace(/^\s*type\s+/, "").trim();
        if (!cleaned) {
          continue;
        }
        const aliasMatch = cleaned.match(
          /^([A-Za-z_$][A-Za-z0-9_$]*)(?:\s+as\s+([A-Za-z_$][A-Za-z0-9_$]*))?$/
        );
        if (aliasMatch) {
          localToEnum.push({
            enumName: aliasMatch[1],
            localName: aliasMatch[2] || aliasMatch[1],
          });
        }
      }
    }

    for (const { enumName, localName } of localToEnum) {
      const memberRe = new RegExp(
        `\\b${escapeRegExp(localName)}\\.([A-Za-z_$][A-Za-z0-9_$]*)\\b`,
        "g"
      );
      for (const memberMatch of content.matchAll(memberRe)) {
        const memberName = memberMatch[1];
        const key = `${enumName}.${memberName}::${toPosixPath(filePath)}`;
        if (!seen.has(key)) {
          seen.set(key, {
            enumName,
            memberName,
            importedBy: toPosixPath(filePath),
          });
        }
      }
    }
  }

  return [...seen.values()].sort((a, b) =>
    `${a.enumName}.${a.memberName}:${a.importedBy}`.localeCompare(
      `${b.enumName}.${b.memberName}:${b.importedBy}`
    )
  );
};

export const parseEnumMembers = (content, references) => {
  const result = new Map();
  const enumNames = new Set(references.map((ref) => ref.enumName));

  for (const enumName of enumNames) {
    const enumRe = new RegExp(
      `export\\s+(?:const\\s+)?enum\\s+${escapeRegExp(enumName)}\\s*\\{`
    );
    const enumMatch = enumRe.exec(content);
    const openBraceIndex = enumMatch
      ? enumMatch.index + enumMatch[0].lastIndexOf("{")
      : -1;
    const body =
      openBraceIndex >= 0
        ? extractBalancedBlock(content, openBraceIndex)
        : null;

    const members = new Map();
    if (body) {
      for (const line of body.split(/\r?\n/)) {
        const stripped = line.replace(/\/\/.*$/, "").trim();
        const memberMatch = stripped.match(
          /^([A-Za-z_$][A-Za-z0-9_$]*)\s*=\s*([^,]+),?$/
        );
        if (memberMatch) {
          members.set(memberMatch[1], memberMatch[2].trim());
        }
      }
    }

    for (const ref of references) {
      if (ref.enumName === enumName) {
        result.set(
          `${enumName}.${ref.memberName}`,
          members.get(ref.memberName)
        );
      }
    }
  }

  return result;
};

export const summarizeEnumChanges = (
  localContent,
  remoteContent,
  references
) => {
  if (references.length === 0) {
    return ["No referenced enum members found in app source"];
  }

  const localMap = parseEnumMembers(localContent, references);
  const remoteMap = parseEnumMembers(remoteContent, references);
  const uniqueKeys = [
    ...new Set(references.map((ref) => `${ref.enumName}.${ref.memberName}`)),
  ].sort();

  const changes = [];
  for (const key of uniqueKeys) {
    const localVal = localMap.get(key);
    const remoteVal = remoteMap.get(key);
    if (localVal === remoteVal) {
      continue;
    }

    if (remoteVal === undefined) {
      changes.push(`${key}: removed (was ${localVal})`);
    } else if (localVal === undefined) {
      changes.push(`${key}: added (${remoteVal})`);
    } else {
      changes.push(`${key}: ${localVal} -> ${remoteVal}`);
    }
  }

  if (changes.length === 0) {
    return [
      `All ${uniqueKeys.length} app-referenced enum value${uniqueKeys.length === 1 ? "" : "s"} unchanged`,
    ];
  }

  return changes;
};

export const runGit = (args, cwd) => {
  const res = spawnSync("git", args, {
    cwd,
    encoding: "utf8",
    env: buildCleanGitEnv(),
  });

  return {
    status: res.status ?? (res.error ? 1 : 0),
    stdout: res.stdout ?? "",
    stderr: res.stderr ?? "",
    error: res.error?.message ?? null,
  };
};

const isSshAuthError = (errorText) => {
  const lower = errorText.toLowerCase();
  return [
    "permission denied",
    "publickey",
    "host key verification failed",
    "could not read from remote",
    "authentication failed",
    "1password",
  ].some((token) => lower.includes(token));
};

const resolveRemoteRef = (repoRoot, submodule, gitRunner) => {
  if (submodule.branch === ".") {
    const branchRes = gitRunner(
      ["rev-parse", "--abbrev-ref", "HEAD"],
      repoRoot
    );
    const branch = branchRes.stdout.trim();
    if (branchRes.status === 0 && branch && branch !== "HEAD") {
      return `refs/heads/${branch}`;
    }
    return "HEAD";
  }

  if (submodule.branch) {
    return `refs/heads/${submodule.branch}`;
  }

  return "HEAD";
};

const inspectUpstreamDiff = ({
  submodule,
  submoduleAbsPath,
  localSha,
  remoteSha,
  remoteRef,
  imports,
  sourceFiles,
  gitRunner,
}) => {
  const fetchRes = gitRunner(
    ["fetch", "--no-tags", submodule.url, remoteRef],
    submoduleAbsPath
  );

  if (fetchRes.status !== 0) {
    const errorMsg = (fetchRes.stderr || fetchRes.error || "").trim();
    return {
      code: "behind",
      message: `Submodule ${submodule.path} differs from upstream (${shortSha(localSha)} vs ${shortSha(remoteSha)}), and detailed diff fetch failed.`,
      details: {
        aheadCount: 0,
        behindCount: 0,
        commits: [],
        changedFiles: [],
        importedChanges: [],
        unimportedChanges: [],
        significant: false,
        seasonSummary: [],
        enumSummary: [],
        fetchError: errorMsg || "git fetch failed",
      },
    };
  }

  const revListRes = gitRunner(
    ["rev-list", "--left-right", "--count", `${localSha}...${remoteSha}`],
    submoduleAbsPath
  );
  const counts = revListRes.stdout.trim().split(/\s+/);
  const aheadCount = Number(counts[0] ?? 0);
  const behindCount = Number(counts[1] ?? 0);

  let code = "behind";
  let message = `Submodule ${submodule.path} is ${behindCount} commit(s) behind upstream (${shortSha(localSha)} -> ${shortSha(remoteSha)}).`;

  if (behindCount > 0 && aheadCount > 0) {
    code = "diverged";
    message = `Submodule ${submodule.path} has diverged from upstream (${aheadCount} ahead, ${behindCount} behind; ${shortSha(localSha)} vs ${shortSha(remoteSha)}).`;
  } else if (behindCount === 0 && aheadCount > 0) {
    code = "ahead";
    message = `Submodule ${submodule.path} is ${aheadCount} commit(s) ahead of upstream (${shortSha(localSha)} vs ${shortSha(remoteSha)}).`;
  }

  const details = {
    aheadCount,
    behindCount,
    commits: [],
    changedFiles: [],
    importedChanges: [],
    unimportedChanges: [],
    significant: false,
    seasonSummary: [],
    enumSummary: [],
    fetchError: null,
  };

  if (behindCount > 0) {
    const logRes = gitRunner(
      ["log", "--format=%h %cs %s", `${localSha}..${remoteSha}`],
      submoduleAbsPath
    );
    details.commits = logRes.stdout
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);

    const diffRes = gitRunner(
      ["diff", "--no-renames", "--name-only", `${localSha}..${remoteSha}`],
      submoduleAbsPath
    );
    details.changedFiles = diffRes.stdout
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);

    const classified = classifyChangedFiles(details.changedFiles, imports);
    details.importedChanges = classified.importedChanges;
    details.unimportedChanges = classified.unimportedChanges;
    details.significant = classified.importedChanges.length > 0;

    const seasonEntry = classified.importedChanges.find((entry) =>
      matchesSubpath(entry.file, "d2-season-info")
    );
    if (seasonEntry) {
      const localSeason = gitRunner(
        ["show", `${localSha}:${seasonEntry.file}`],
        submoduleAbsPath
      );
      const remoteSeason = gitRunner(
        ["show", `${remoteSha}:${seasonEntry.file}`],
        submoduleAbsPath
      );
      if (localSeason.status === 0 && remoteSeason.status === 0) {
        details.seasonSummary = summarizeSeasonChanges(
          localSeason.stdout,
          remoteSeason.stdout
        );
      } else if (localSeason.status === 0 && remoteSeason.status !== 0) {
        details.seasonSummary = [
          `${seasonEntry.file} was removed or renamed upstream`,
        ];
      }
    }

    const enumEntry = classified.importedChanges.find((entry) =>
      matchesSubpath(entry.file, "generated-enums")
    );
    if (enumEntry) {
      const localEnums = gitRunner(
        ["show", `${localSha}:${enumEntry.file}`],
        submoduleAbsPath
      );
      const remoteEnums = gitRunner(
        ["show", `${remoteSha}:${enumEntry.file}`],
        submoduleAbsPath
      );
      if (localEnums.status === 0 && remoteEnums.status === 0) {
        const enumRefs = extractEnumMemberReferences(
          sourceFiles,
          submodule.path
        );
        details.enumSummary = summarizeEnumChanges(
          localEnums.stdout,
          remoteEnums.stdout,
          enumRefs
        );
      } else if (localEnums.status === 0 && remoteEnums.status !== 0) {
        details.enumSummary = [
          `${enumEntry.file} was removed or renamed upstream`,
        ];
      }
    }
  }

  return { code, message, details };
};

export const checkSingleSubmodule = ({
  repoRoot,
  submodule,
  sourceFiles,
  allowOutdatedData = false,
  gitRunner = runGit,
}) => {
  const submoduleAbsPath = path.resolve(repoRoot, submodule.path);
  const imports = findSubmoduleImports(sourceFiles, submodule.path);
  const issues = [];

  const statusCmd = gitRunner(
    ["submodule", "status", "--", submodule.path],
    repoRoot
  );
  const hasGitEntry = existsSync(path.join(submoduleAbsPath, ".git"));
  if (!hasGitEntry || statusCmd.stdout.trimStart().startsWith("-")) {
    issues.push({
      code: "uninitialized",
      overridable: false,
      message: `Submodule ${submodule.path} is not initialized.`,
    });
    return {
      path: submodule.path,
      url: submodule.url,
      localSha: null,
      localDate: null,
      recordedSha: null,
      remoteSha: null,
      issues,
      details: null,
      ok: false,
      overridden: false,
    };
  }

  const headRes = gitRunner(["rev-parse", "HEAD"], submoduleAbsPath);
  const rawHead = headRes.stdout.trim().toLowerCase();
  const localSha =
    headRes.status === 0 && /^[0-9a-f]{40}$/.test(rawHead) ? rawHead : null;

  if (!localSha) {
    const errorText = (headRes.stderr || headRes.error || "").trim();
    issues.push({
      code: "invalid-head",
      overridable: false,
      message: `Could not resolve HEAD for submodule ${submodule.path}${errorText ? `: ${errorText}` : "."}`,
    });
    return {
      path: submodule.path,
      url: submodule.url,
      localSha: null,
      localDate: null,
      recordedSha: null,
      remoteSha: null,
      issues,
      details: null,
      ok: false,
      overridden: false,
    };
  }

  const dateRes = gitRunner(
    ["log", "-1", "--format=%cs", "HEAD"],
    submoduleAbsPath
  );
  const localDate = dateRes.status === 0 ? dateRes.stdout.trim() : null;

  const lsTreeRes = gitRunner(
    ["ls-tree", "HEAD", "--", submodule.path],
    repoRoot
  );
  const recordedShaMatch = lsTreeRes.stdout.match(/\b([0-9a-f]{40})\b/i);
  const recordedSha = recordedShaMatch
    ? recordedShaMatch[1].toLowerCase()
    : null;

  if (recordedSha && recordedSha !== localSha) {
    issues.push({
      code: "commit-mismatch",
      overridable: true,
      message: `Checked-out commit (${shortSha(localSha)}) differs from superproject HEAD (${shortSha(recordedSha)}).`,
    });
  }

  const dirtyRes = gitRunner(["status", "--porcelain"], submoduleAbsPath);
  if (dirtyRes.status !== 0) {
    const errorText = (dirtyRes.stderr || dirtyRes.error || "").trim();
    issues.push({
      code: "status-error",
      overridable: true,
      message: `Could not inspect working tree status for submodule ${submodule.path}${errorText ? `: ${errorText}` : "."}`,
    });
  } else if (dirtyRes.stdout.trim().length > 0) {
    issues.push({
      code: "dirty",
      overridable: true,
      message: `Submodule ${submodule.path} has uncommitted local changes.`,
    });
  }

  const remoteRef = resolveRemoteRef(repoRoot, submodule, gitRunner);
  const lsRemoteRes = gitRunner(
    ["ls-remote", submodule.url, remoteRef],
    repoRoot
  );
  const remoteShaMatch = lsRemoteRes.stdout.match(/^([0-9a-f]{40})\s+/im);
  const remoteSha = remoteShaMatch ? remoteShaMatch[1].toLowerCase() : null;

  let details = null;
  if (lsRemoteRes.status !== 0 || !remoteSha) {
    const errorText = (lsRemoteRes.stderr || lsRemoteRes.error || "").trim();
    const sshHint = isSshAuthError(errorText)
      ? "Check your SSH key / pending 1Password approval prompt and retry."
      : null;
    issues.push({
      code: "remote-unreachable",
      overridable: true,
      message: `Could not query upstream ${submodule.url} (${remoteRef})${errorText ? `: ${errorText}` : "."}`,
      sshHint,
    });
  } else if (remoteSha !== localSha) {
    const inspected = inspectUpstreamDiff({
      submodule,
      submoduleAbsPath,
      localSha,
      remoteSha,
      remoteRef,
      imports,
      sourceFiles,
      gitRunner,
    });
    issues.push({
      code: inspected.code,
      overridable: true,
      message: inspected.message,
    });
    details = inspected.details;
  }

  const hasBlocking = issues.some((issue) => !issue.overridable);
  const hasOverridable = issues.some((issue) => issue.overridable);
  const ok = !hasBlocking && (!hasOverridable || allowOutdatedData);
  const overridden = !hasBlocking && hasOverridable && allowOutdatedData;

  return {
    path: submodule.path,
    url: submodule.url,
    localSha,
    localDate,
    recordedSha,
    remoteSha,
    issues,
    details,
    ok,
    overridden,
  };
};

export const checkSubmodules = ({
  repoRoot,
  allowOutdatedData = false,
  gitRunner = runGit,
  requiredSubmodules = REQUIRED_SUBMODULES,
}) => {
  const gitmodulesPath = path.join(repoRoot, ".gitmodules");
  if (!existsSync(gitmodulesPath)) {
    if (requiredSubmodules.length === 0) {
      return { ok: true, overridden: false, results: [] };
    }
    return {
      ok: false,
      overridden: false,
      results: [
        {
          path: ".gitmodules",
          url: null,
          localSha: null,
          localDate: null,
          recordedSha: null,
          remoteSha: null,
          issues: [
            {
              code: "missing-config",
              overridable: false,
              message:
                "Missing .gitmodules; cannot verify required submodule data.",
            },
          ],
          details: null,
          ok: false,
          overridden: false,
        },
      ],
    };
  }

  const submodules = parseGitmodules(readFileSync(gitmodulesPath, "utf8"));
  const sourceFiles = readSourceFiles(
    repoRoot,
    submodules.map((sub) => sub.path)
  );
  const results = submodules.map((submodule) =>
    checkSingleSubmodule({
      repoRoot,
      submodule,
      sourceFiles,
      allowOutdatedData,
      gitRunner,
    })
  );

  const configuredPaths = new Set(submodules.map((sub) => sub.path));
  for (const requiredPath of requiredSubmodules) {
    if (!configuredPaths.has(requiredPath)) {
      results.push({
        path: requiredPath,
        url: null,
        localSha: null,
        localDate: null,
        recordedSha: null,
        remoteSha: null,
        issues: [
          {
            code: "missing-config",
            overridable: false,
            message: `Required submodule ${requiredPath} is missing or malformed in .gitmodules.`,
          },
        ],
        details: null,
        ok: false,
        overridden: false,
      });
    }
  }

  return {
    ok: results.every((result) => result.ok),
    overridden: results.some((result) => result.overridden),
    results,
  };
};

const formatDetailsSection = (details) => {
  const lines = [];

  if (details.fetchError) {
    lines.push(`  Detailed diff unavailable: ${details.fetchError}`);
    return lines;
  }

  if (details.commits.length > 0) {
    lines.push("  Upstream commits:");
    for (const commit of details.commits.slice(0, MAX_DISPLAY_COMMITS)) {
      lines.push(`    - ${commit}`);
    }
    if (details.commits.length > MAX_DISPLAY_COMMITS) {
      lines.push(
        `    ... and ${details.commits.length - MAX_DISPLAY_COMMITS} more commit(s)`
      );
    }
  }

  if (details.behindCount > 0) {
    lines.push("  Impact on this app:");
    if (details.importedChanges.length > 0) {
      for (const item of details.importedChanges) {
        lines.push(
          `    - Affects imported file ${item.file} (used by ${item.importedBy.join(", ")})`
        );
      }
      for (const line of details.seasonSummary) {
        lines.push(`      ${line}`);
      }
      for (const line of details.enumSummary) {
        lines.push(`      ${line}`);
      }
    } else {
      lines.push("    - No app-imported files changed.");
    }

    if (details.unimportedChanges.length > 0) {
      const sample = details.unimportedChanges.slice(
        0,
        MAX_DISPLAY_UNIMPORTED_FILES
      );
      const suffix =
        details.unimportedChanges.length > MAX_DISPLAY_UNIMPORTED_FILES
          ? `, ... (+${details.unimportedChanges.length - MAX_DISPLAY_UNIMPORTED_FILES} more)`
          : "";
      lines.push(
        `    - Other non-imported files (${details.unimportedChanges.length}): ${sample.join(", ")}${suffix}`
      );
    }
  }

  return lines;
};

const formatRemediationSection = (result, mode) => {
  const lines = [];
  const codes = new Set(result.issues.map((issue) => issue.code));
  const hasBlocking = result.issues.some((issue) => !issue.overridable);
  const hasOverridable = result.issues.some((issue) => issue.overridable);

  if (codes.has("uninitialized")) {
    lines.push("  Fix: run `git submodule update --init`");
  }
  if (codes.has("behind") || codes.has("diverged")) {
    lines.push(
      `  To update: git submodule update --remote ${result.path} (then commit the updated submodule)`
    );
  }
  if (codes.has("commit-mismatch")) {
    lines.push(
      `  Fix: run \`git submodule update ${result.path}\` (or commit the submodule change)`
    );
  }
  if (!hasBlocking && hasOverridable && !result.ok) {
    const overrideExample =
      mode === "deploy"
        ? "pnpm run deploy -- --allow-outdated-data (or set ALLOW_OUTDATED_DATA=1)"
        : "pnpm run check:submodule -- --allow-outdated-data (or set ALLOW_OUTDATED_DATA=1)";
    lines.push(`  To override: ${overrideExample}`);
  }

  return lines;
};

export const formatCheckReport = (checkResult, { mode = "check" } = {}) => {
  if (checkResult.results.length === 0) {
    return "No submodules configured in .gitmodules.";
  }

  const lines = [];

  if (checkResult.overridden) {
    lines.push(
      "WARNING: Proceeding with out-of-date/unverified submodule data due to user override (--allow-outdated-data / ALLOW_OUTDATED_DATA)."
    );
  }

  for (const result of checkResult.results) {
    if (result.issues.length === 0) {
      const dateSuffix = result.localDate ? `, ${result.localDate}` : "";
      lines.push(
        `Submodule ${result.path} is up to date (${shortSha(result.localSha)}${dateSuffix}).`
      );
      continue;
    }

    for (const issue of result.issues) {
      lines.push(`- ${issue.message}`);
      if (issue.sshHint) {
        lines.push(`  Hint: ${issue.sshHint}`);
      }
    }

    if (result.details) {
      lines.push(...formatDetailsSection(result.details));
    }

    if (!result.ok) {
      lines.push(...formatRemediationSection(result, mode));
    }
  }

  return lines.join("\n");
};
