#!/usr/bin/env node

import fs from "node:fs/promises";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { verifyFigmaBundle } from "./verify-figma-bundle.mjs";

const fail = (message) => {
  throw new Error(`[build-figma-bundle] ${message}`);
};

const parseArgs = () => {
  const args = process.argv.slice(2);
  const parsed = {};

  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (!arg.startsWith("--")) {
      continue;
    }

    const key = arg.slice(2);
    const value = args[i + 1];
    if (!value || value.startsWith("--")) {
      fail(`Missing value for --${key}`);
    }
    parsed[key] = value;
    i += 1;
  }

  return parsed;
};

const runCommand = (command, args, cwd) => {
  const result = spawnSync(command, args, {
    cwd,
    stdio: "inherit",
    shell: true,
  });

  if (typeof result.status === "number" && result.status !== 0) {
    fail(`Command failed: ${command} ${args.join(" ")} (exit ${result.status})`);
  }

  if (result.error) {
    fail(`Unable to execute ${command}: ${result.error.message}`);
  }
};

const getNpmCommand = () => (process.platform === "win32" ? "npm.cmd" : "npm");

const buildAndPublishBundle = async ({ source, target, repoRoot = process.cwd() }) => {
  const sourceDir = path.resolve(repoRoot, source);
  const buildDir = path.join(sourceDir, "build");
  const sourceNodeModulesDir = path.join(sourceDir, "node_modules");
  const targetDir = path.resolve(repoRoot, target);

  const npmCmd = getNpmCommand();
  try {
    await fs.access(sourceNodeModulesDir);
  } catch {
    runCommand(npmCmd, ["install"], sourceDir);
  }
  runCommand(npmCmd, ["run", "build"], sourceDir);

  await fs.rm(targetDir, { recursive: true, force: true });
  await fs.mkdir(targetDir, { recursive: true });
  await fs.cp(buildDir, targetDir, { recursive: true });

  await verifyFigmaBundle({ source, target, repoRoot });
};

const run = async () => {
  const { source, target } = parseArgs();

  if (!source || !target) {
    fail("Usage: node scripts/build-figma-bundle.mjs --source <dir> --target <dir>");
  }

  await buildAndPublishBundle({ source, target });
  console.log(`[build-figma-bundle] Published ${source} -> ${target}`);
};

const currentFile = fileURLToPath(import.meta.url);

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(currentFile)) {
  run().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
