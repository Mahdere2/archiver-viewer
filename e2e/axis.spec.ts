import { compressedLink, inTestWindow } from "./support/links";
import { CURRENT, INJECTION, PRESSURE } from "./support/processVariables";
import { expect, test } from "./support/test";
import { checkMark } from "./support/viewer";

test("the logarithmic option redraws the axis by decades and back", async ({ viewer, archiver }) => {
  await viewer.open(compressedLink(inTestWindow(PRESSURE.name)));
  const linear = await viewer.valueLabels();
  expect(linear.slice(0, 2)).toEqual(["1.00e-7", "9.00e-8"]);
  archiver.forgetRequests();

  await viewer.axisCheckbox("mBar", "Log").click();

  await expect(checkMark(viewer.axisCheckbox("mBar", "Log"))).toBeVisible();
  await expect.poll(() => viewer.valueLabels()).not.toEqual(linear);
  const logarithmic = await viewer.valueLabels();
  expect(logarithmic).toContain("1.00e-9");
  expect(logarithmic).toContain("1.00e-8");
  expect(logarithmic).toContain("1.00e-7");
  expect(await viewer.plottedColors()).toEqual(["#000080"]);
  await viewer.capture("logarithmic-axis");

  await viewer.axisCheckbox("mBar", "Log").click();
  await expect.poll(() => viewer.valueLabels()).toEqual(linear);
  expect(archiver.requests).toEqual([]);
});

test("manual limits fix the axis until they are switched off", async ({ page, viewer }) => {
  await viewer.open(compressedLink(inTestWindow(CURRENT.name)));
  const automatic = await viewer.valueLabels();
  expect([automatic[0], automatic[automatic.length - 1]]).toEqual(["105.000", "95.000"]);
  await expect(page.getByPlaceholder("yMax")).toBeHidden();

  await viewer.axisCheckbox("mA", "Manual Y Limit").click();
  await page.getByPlaceholder("yMax").fill("120");
  await page.getByPlaceholder("yMax").press("Enter");
  await page.getByPlaceholder("yMin").fill("80");
  await page.getByPlaceholder("yMin").press("Enter");

  await expect.poll(async () => (await viewer.valueLabels())[0]).toBe("120.000");
  await expect.poll(async () => (await viewer.valueLabels()).pop()).toBe("80.000");
  await expect(page.getByPlaceholder("yMax 120")).toBeVisible();
  await expect(page.getByPlaceholder("yMin 80")).toBeVisible();
  await viewer.capture("manual-limits");

  await viewer.axisCheckbox("mA", "Manual Y Limit").click();
  await expect.poll(() => viewer.valueLabels()).toEqual(automatic);
  await expect(page.getByPlaceholder("yMax")).toBeHidden();
});

test("a limit that is not a number is ignored", async ({ page, viewer }) => {
  await viewer.open(compressedLink(inTestWindow(CURRENT.name)));
  const automatic = await viewer.valueLabels();
  await viewer.axisCheckbox("mA", "Manual Y Limit").click();

  await page.getByPlaceholder("yMax").fill("high");
  await page.getByPlaceholder("yMax").press("Enter");

  expect(await viewer.valueLabels()).toEqual(automatic);
});

test("variables with the same unit share one axis until the last is removed", async ({ page, viewer }) => {
  const axes = page.getByText("Chart Series:");
  await viewer.open(compressedLink(inTestWindow(CURRENT.name, INJECTION.name, PRESSURE.name)));
  await expect(axes).toHaveCount(2);
  const unitLabels = async () => (await viewer.chartTexts()).filter((text) => text === "mA" || text === "mBar");
  expect(await unitLabels()).toEqual(["mA", "mBar"]);

  await viewer.entry(CURRENT.name).getByRole("button", { name: "Remove" }).click();
  await expect(axes).toHaveCount(2);

  await viewer.entry(INJECTION.name).getByRole("button", { name: "Remove" }).click();
  await expect(axes).toHaveCount(1);
  await expect.poll(unitLabels).toEqual(["mBar"]);
});
