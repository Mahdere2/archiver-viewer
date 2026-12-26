import type { Page } from "@playwright/test";
import { compressedLink, inTestWindow } from "./support/links";
import { CURRENT, FAILING, MODE, PRESSURE } from "./support/processVariables";
import { expect, test } from "./support/test";
import { NOW } from "./support/time";
import type { Viewer } from "./support/viewer";

const threeVariables = compressedLink(inTestWindow(CURRENT.name, PRESSURE.name, MODE.name));

async function expectSameAppearance(page: Page, name: string): Promise<void> {
  const version = page.getByText("Version:").locator("span");
  await version.evaluate((element, sameWidthInEveryBuild) => {
    element.textContent = sameWidthInEveryBuild;
  }, "0000-00-00-0000000");
  await expect(page).toHaveScreenshot(`${name}.png`, { fullPage: true, mask: [version] });
}

async function openWithFixedTime(viewer: Viewer, link: string): Promise<void> {
  await viewer.page.clock.setFixedTime(NOW);
  await viewer.open(link);
}

const paintedPixels = (viewer: Viewer): Promise<number> =>
  viewer.canvas.evaluate((element) => {
    const canvas = element as HTMLCanvasElement;
    const pixels = canvas.getContext("2d")?.getImageData(0, 0, canvas.width, canvas.height).data ?? [];
    let painted = 0;
    for (let index = 3; index < pixels.length; index += 4) {
      painted += pixels[index] > 0 ? 1 : 0;
    }
    return painted;
  });

test("empty viewer", async ({ page, viewer }) => {
  await openWithFixedTime(viewer, "/");
  await expectSameAppearance(page, "empty");
});

test("three variables with different units", async ({ page, viewer }) => {
  await openWithFixedTime(viewer, threeVariables);
  expect(await paintedPixels(viewer)).toBeGreaterThan(10_000);
  await expectSameAppearance(page, "three-variables");
});

test("one variable hidden", async ({ page, viewer }) => {
  await openWithFixedTime(viewer, threeVariables);
  await viewer.entry(CURRENT.name).getByTitle("Dataset visibility").click();
  await page.mouse.move(5, 5);
  await expectSameAppearance(page, "hidden-variable");
});

test("logarithmic axis with manual limits", async ({ page, viewer }) => {
  await openWithFixedTime(viewer, compressedLink(inTestWindow(PRESSURE.name)));
  await viewer.axisCheckbox("mBar", "Log").click();
  await viewer.axisCheckbox("mBar", "Manual Y Limit").click();
  await page.getByPlaceholder("yMax").fill("1e-6");
  await page.getByPlaceholder("yMax").press("Enter");
  await page.mouse.move(5, 5);
  await expectSameAppearance(page, "logarithmic-axis");
});

test("tooltip over a sample", async ({ page, viewer }) => {
  await openWithFixedTime(viewer, compressedLink(inTestWindow(CURRENT.name)));
  await viewer.hoverSample("11:03:00", 97.061);
  await expect.poll(() => viewer.tooltipLines()).toHaveLength(2);
  await expectSameAppearance(page, "tooltip");
});

test("search results", async ({ page, viewer }) => {
  await openWithFixedTime(viewer, compressedLink(inTestWindow()));
  await viewer.searchFor("*");
  await viewer.expectOpaque(viewer.dialogOk);
  await viewer.settled();
  await expectSameAppearance(page, "search-results");
});

test("table with the plotted samples", async ({ page, viewer }) => {
  await openWithFixedTime(viewer, compressedLink(inTestWindow(CURRENT.name)));
  await viewer.entry(CURRENT.name).getByTitle("View Data").click();
  await viewer.expectOpaque(page.getByRole("button", { name: "Fechar" }));
  await page.mouse.move(5, 5);
  await expectSameAppearance(page, "samples-table");
});

test("shortcuts dialog", async ({ page, viewer }) => {
  await openWithFixedTime(viewer, compressedLink(inTestWindow()));
  await viewer.control("Shortcuts information").click();
  await viewer.expectOpaque(page.getByText("Shortcuts Information", { exact: true }));
  await page.mouse.move(5, 5);
  await expectSameAppearance(page, "shortcuts");
});

test("alert for a failed variable", async ({ page, viewer }) => {
  await openWithFixedTime(viewer, compressedLink(inTestWindow(FAILING.name)));
  await viewer.expectOpaque(viewer.alerts);
  await page.clock.pauseAt(NOW);
  await expectSameAppearance(page, "failure-alert");
});
