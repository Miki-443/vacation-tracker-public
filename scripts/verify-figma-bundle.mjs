#!/usr/bin/env node

import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const fail = (message) => {
  throw new Error(`[verify-figma-bundle] ${message}`);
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

const readText = async (filePath) => fs.readFile(filePath, "utf8");

const ensureExists = async (filePath, description) => {
  try {
    await fs.access(filePath);
  } catch {
    fail(`Missing ${description}: ${filePath}`);
  }
};

export const verifyFigmaBundle = async ({ source, target, repoRoot = process.cwd() }) => {
  const sourceDir = path.resolve(repoRoot, source);
  const targetDir = path.resolve(repoRoot, target);

  const indexHtmlPath = path.join(targetDir, "index.html");
  const envBootstrapPath = path.join(targetDir, "assets", "env-bootstrap.js");
  const viteConfigPath = path.join(sourceDir, "vite.config.ts");

  await ensureExists(indexHtmlPath, "published index.html");
  await ensureExists(envBootstrapPath, "published env-bootstrap.js");
  await ensureExists(viteConfigPath, "vite config");

  const html = await readText(indexHtmlPath);
  const appMatch = html.match(/src\s*=\s*["'](?:\.\/|\/)?assets\/(app-[^"']+\.js)["']/);
  if (!appMatch) {
    fail(`${indexHtmlPath} does not reference assets/app-<hash>.js`);
  }

  const appBundlePath = path.join(targetDir, "assets", appMatch[1]);
  await ensureExists(appBundlePath, "app entry bundle");

  const appBundle = await readText(appBundlePath);
  const envIdx = appBundle.indexOf("env-bootstrap.js");
  if (envIdx === -1) {
    fail(`${appBundlePath} does not import env-bootstrap.js`);
  }

  const indexMatch = appBundle.match(/index-[\w-]+\.js/);
  if (indexMatch) {
    const indexIdx = appBundle.indexOf(indexMatch[0]);
    if (indexIdx !== -1 && envIdx > indexIdx) {
      fail(`env-bootstrap.js import appears after ${indexMatch[0]} in ${appBundlePath}`);
    }
  }

  const viteConfig = await readText(viteConfigPath);
  if (!viteConfig.includes("alias") || !viteConfig.includes("react-dom") || !viteConfig.includes("react")) {
    fail(`${viteConfigPath} is missing expected react/react-dom alias configuration`);
  }
};

const run = async () => {
  const { source, target } = parseArgs();

  if (!source || !target) {
    fail("Usage: node scripts/verify-figma-bundle.mjs --source <dir> --target <dir>");
  }

  await verifyFigmaBundle({ source, target });
  console.log(`[verify-figma-bundle] OK: ${target}`);
};

const currentFile = fileURLToPath(import.meta.url);

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(currentFile)) {
  run().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
