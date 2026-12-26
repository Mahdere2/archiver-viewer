import type { Locator, Page } from "@playwright/test";
import { compressedLink, inTestWindow } from "./support/links";
import {
  BEAMLINE,
  CURRENT,
  FAILING,
  FAST,
  INJECTION,
  MODE,
  PRESSURE,
  WITHOUT_OPTIMISED_DATA,
  WITHOUT_SAMPLES,
} from "./support/processVariables";
import { expect, test } from "./support/test";
import { utc } from "./support/time";
import { checkMark } from "./support/viewer";

const PLOTTABLE = [
  CURRENT,
  INJECTION,
  PRESSURE,
  MODE,
  FAST,
  WITHOUT_OPTIMISED_DATA,
  FAILING,
  WITHOUT_SAMPLES,
  BEAMLINE,
];

const resultRow = (page: Page, name: string): Locator =>
  page.locator("tbody tr").filter({ has: page.getByRole("cell", { name, exact: true }) });

const checkboxes = (page: Page, name: string) => {
  const boxes = resultRow(page, name).getByTestId("checkbox");
  return { select: boxes.nth(0), optimise: boxes.nth(1), diff: boxes.nth(2) };
};

const resultNames = (page: Page): Promise<string[]> => page.locator("tbody tr td:nth-child(5)").allTextContents();

test("a search lists the matching variables that can be plotted", async ({ page, viewer, archiver }) => {
  await viewer.open(compressedLink(inTestWindow()));

  await viewer.searchFor("*");
  await expect(viewer.dialogOk).toBeVisible();

  expect(archiver.searchRequests()).toEqual(["?pv=*&limit=500"]);
  expect((await resultNames(page)).sort()).toEqual(PLOTTABLE.map(({ name }) => name).sort());
  await expect(resultRow(page, PRESSURE.name).getByRole("cell")).toHaveText([
    PRESSURE.name,
    "",
    "",
    "",
    PRESSURE.name,
    "mBar",
    "2",
    "fake-host-vacuum",
    "DBR_SCALAR_DOUBLE",
    "10 Hz",
    "main-appliance",
  ]);
  await expect(resultRow(page, BEAMLINE.name).getByRole("cell").last()).toHaveText("beamlines-appliance");
  await viewer.expectOpaque(viewer.dialogOk);
  await viewer.capture("search-results");
});

test("only variables with many samples are proposed for optimisation", async ({ page, viewer }) => {
  await viewer.open(compressedLink(inTestWindow()));

  await viewer.searchFor("FAKE:Demo-*");
  await expect(viewer.dialogOk).toBeVisible();

  await expect(checkMark(checkboxes(page, FAST.name).optimise)).toBeVisible();
  await expect(checkMark(checkboxes(page, CURRENT.name).optimise)).toBeHidden();
  await expect(checkMark(checkboxes(page, MODE.name).optimise)).toBeHidden();
});

test("the selected results are plotted with the chosen options", async ({ page, viewer, archiver }) => {
  await viewer.open(compressedLink(inTestWindow()));
  await viewer.searchFor("FAKE:Demo-*");
  await checkboxes(page, CURRENT.name).select.click();
  await checkboxes(page, FAST.name).select.click();
  await checkboxes(page, INJECTION.name).select.click();
  await checkboxes(page, INJECTION.name).diff.click();
  archiver.forgetRequests();

  await viewer.dialogOk.click();
  await viewer.settled();

  await expect(viewer.dialogOk).toBeHidden();
  await viewer.expectEntries([
    { name: CURRENT.name, optimised: false, diff: false },
    { name: INJECTION.name, optimised: false, diff: true },
    { name: FAST.name, unit: "um", optimised: true, bins: "800", diff: false },
  ]);
  const range = { from: utc("14:00:00"), to: utc("14:10:00") };
  expect(archiver.dataRequests()).toEqual([
    { pv: CURRENT.name, ...range },
    { pv: INJECTION.name, ...range },
    { pv: `optimized_800(${FAST.name})`, ...range },
  ]);
  await viewer.expectConfig({
    pvs: [
      `${CURRENT.name}__rgba(0, 0, 128, 1.0)`,
      `${INJECTION.name}_diff__rgba(60, 180, 75, 1.0)`,
      `optimized_800(${FAST.name})__rgba(230, 25, 75, 1.0)`,
    ],
  });
  expect((await viewer.plottedColors()).sort()).toEqual(["#000080", "#3cb44b", "#e6194b"]);
  await viewer.capture("search-plotted");
});

test("select all and deselect all change every result", async ({ page, viewer, archiver }) => {
  await viewer.open(compressedLink(inTestWindow()));
  await viewer.searchFor("FAKE:Demo-Beam:*");
  await page.getByRole("button", { name: "Select All", exact: true }).click();
  await expect(checkMark(checkboxes(page, CURRENT.name).select)).toBeVisible();
  await expect(checkMark(checkboxes(page, INJECTION.name).select)).toBeVisible();

  await page.getByRole("button", { name: "Deselect All", exact: true }).click();
  await expect(checkMark(checkboxes(page, CURRENT.name).select)).toBeHidden();
  await page.getByRole("button", { name: "Select All", exact: true }).click();
  await viewer.dialogOk.click();
  await viewer.settled();

  await viewer.expectEntries([{ name: CURRENT.name }, { name: INJECTION.name }]);
  expect(archiver.dataRequests()).toHaveLength(2);
});

test("cancelling a search plots nothing", async ({ page, viewer, archiver }) => {
  await viewer.open(compressedLink(inTestWindow()));
  await viewer.searchFor("FAKE:Demo-Beam:*");
  await page.getByRole("button", { name: "Select All", exact: true }).click();

  await page.getByRole("button", { name: "Cancel", exact: true }).click();

  await expect(viewer.dialogOk).toBeHidden();
  await viewer.settled();
  await viewer.expectEntries([]);
  expect(archiver.dataRequests()).toEqual([]);
});

test("a search without matches opens an empty list", async ({ page, viewer, archiver }) => {
  await viewer.open(compressedLink(inTestWindow()));

  await viewer.searchFor("NOTHING-*");

  await expect(viewer.dialogOk).toBeVisible();
  expect(await resultNames(page)).toEqual([]);
  expect(archiver.searchRequests()).toEqual(["?pv=NOTHING-*&limit=500"]);
  expect(archiver.metadataRequests()).toEqual([]);
});

test("plotting a variable that is already plotted does not duplicate it", async ({ page, viewer }) => {
  await viewer.open(compressedLink(inTestWindow(CURRENT.name)));
  await viewer.searchFor(CURRENT.name);
  await checkboxes(page, CURRENT.name).select.click();
  await viewer.dialogOk.click();
  await viewer.settled();

  await viewer.expectEntries([{ name: CURRENT.name }]);
  expect(await viewer.samples(CURRENT.name)).toHaveLength(61);
});
