import { compressedLink, inTestWindow } from "./support/links";
import { CURRENT, INJECTION, MODE, PRESSURE } from "./support/processVariables";
import { expect, test } from "./support/test";
import { utc } from "./support/time";
import type { Viewer } from "./support/viewer";

const TITLE = "Sun Mar 10 2024 11:03:00.0 -0300";
const sampleAtThreeMinutes = (variable: typeof CURRENT): number =>
  Number(variable.valueAt(new Date(utc("14:03:00")).getTime() / 1000));

test("the tooltip describes only the sample under the pointer by default", async ({ page, viewer }) => {
  await viewer.open(compressedLink(inTestWindow(CURRENT.name, INJECTION.name)));
  expect(await viewer.tooltipLines()).toEqual([]);

  await viewer.hoverSample("11:03:00", sampleAtThreeMinutes(CURRENT));
  await expect.poll(() => viewer.tooltipLines()).toEqual([TITLE, `${CURRENT.name}: 97.061`]);
  await viewer.capture("tooltip-single");

  await viewer.hoverSample("11:03:00", sampleAtThreeMinutes(INJECTION));
  await expect.poll(() => viewer.tooltipLines()).toEqual([TITLE, `${INJECTION.name}: 54.122`]);

  await page.mouse.move(5, 5);
  await expect.poll(() => viewer.tooltipLines()).toEqual([]);
});

test("the pointer away from every sample shows no tooltip", async ({ viewer }) => {
  await viewer.open(compressedLink(inTestWindow(CURRENT.name)));

  await viewer.hoverSample("11:03:00", 104);

  expect(await viewer.tooltipLines()).toEqual([]);
});

const cursorLines = async (viewer: Viewer): Promise<number> =>
  (await viewer.drawing()).lines.filter(({ color }) => color === "#ff0000").length;

test("switching the tooltip button draws a cursor line and is remembered after a reload", async ({ page, viewer }) => {
  const timeUsedByTheBrowserToExpireCookies = new Date();
  await viewer.open(compressedLink(inTestWindow(CURRENT.name)));
  await page.clock.setSystemTime(timeUsedByTheBrowserToExpireCookies);
  const value = sampleAtThreeMinutes(CURRENT);
  await viewer.hoverSample("11:03:00", value);
  expect(await cursorLines(viewer)).toBe(0);

  await viewer.control("Show all in tooltip").click();
  await viewer.hoverSample("11:03:00", value);
  await expect.poll(() => cursorLines(viewer)).toBe(1);

  await page.reload();
  await viewer.settled();
  await viewer.hoverSample("11:03:00", value);
  await expect.poll(() => cursorLines(viewer)).toBe(1);

  await viewer.control("Show all in tooltip").click();
  await viewer.hoverSample("11:03:00", value);
  await expect.poll(() => cursorLines(viewer)).toBe(0);
});

test.describe("known bug: show all in tooltip still shows one variable", () => {
  test("the other variables are missing from the tooltip", async ({ viewer }) => {
    await viewer.open(compressedLink(inTestWindow(CURRENT.name, MODE.name, PRESSURE.name)));

    await viewer.control("Show all in tooltip").click();
    await viewer.hoverSample("11:03:00", sampleAtThreeMinutes(CURRENT));
    await viewer.nudgePointerOverSample("11:03:00", sampleAtThreeMinutes(CURRENT));

    await expect.poll(() => cursorLines(viewer)).toBe(1);
    await expect.poll(() => viewer.tooltipLines()).toEqual([TITLE, `${CURRENT.name}: 97.061`]);
    await viewer.capture("tooltip-cursor", { fullPage: false });
  });
});

test.describe("known bug: show all in tooltip hides the tooltip at first", () => {
  test("the tooltip appears only when the pointer moves again over the sample", async ({ viewer }) => {
    await viewer.open(compressedLink(inTestWindow(CURRENT.name)));
    await viewer.control("Show all in tooltip").click();

    await viewer.hoverSample("11:03:00", sampleAtThreeMinutes(CURRENT));
    await expect.poll(() => cursorLines(viewer)).toBe(1);
    expect(await viewer.tooltipLines()).toEqual([]);

    await viewer.nudgePointerOverSample("11:03:00", sampleAtThreeMinutes(CURRENT));
    await expect.poll(() => viewer.tooltipLines()).toEqual([TITLE, `${CURRENT.name}: 97.061`]);
  });
});
