import { readFile } from "node:fs/promises";

const [resultsPath, coveragePath] = process.argv.slice(2);
const readJson = async (path) => JSON.parse(await readFile(path, "utf8"));
const results = await readJson(resultsPath);
const { total } = await readJson(coveragePath);

const knownBugs = results.testResults
  .flatMap(({ assertionResults }) => assertionResults)
  .filter(({ ancestorTitles }) => ancestorTitles.some((title) => title.startsWith("known bug")));

const coverageRows = ["statements", "branches", "functions", "lines"].map(
  (metric) => `| ${metric} | ${total[metric].covered} / ${total[metric].total} | ${total[metric].pct}% |`
);

console.log(
  [
    "## Unit and integration tests",
    "",
    "| Passed | Failed | Total | Recording a known bug |",
    "|---|---|---|---|",
    `| ${results.numPassedTests} | ${results.numFailedTests} | ${results.numTotalTests} | ${knownBugs.length} |`,
    "",
    "| Coverage | Covered | Share |",
    "|---|---|---|",
    ...coverageRows,
  ].join("\n")
);
