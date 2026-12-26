import { basename, resolve } from "path";

const repositoryRoot = resolve(__dirname, "../..");

export const siteDirectory = resolve(repositoryRoot, process.env.E2E_SITE_DIR || "build");
const siteName = basename(siteDirectory);
export const buildName = process.env.E2E_BUILD_NAME || (siteName === "build" ? "current" : siteName);
export const port = Number(process.env.E2E_PORT || 43170);
export const evidenceDirectory = resolve(repositoryRoot, "evidence", buildName);
export const reportDirectory = resolve(repositoryRoot, "playwright-report", buildName);
export const visualBaselineDirectory = resolve(
  repositoryRoot,
  process.env.E2E_VISUAL_BASELINE || "evidence/visual-baseline"
);
