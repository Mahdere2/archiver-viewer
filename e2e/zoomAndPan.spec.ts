import { compressedLink, inTestWindow } from "./support/links";
import { CURRENT, INJECTION } from "./support/processVariables";
import { expect, test } from "./support/test";
import { MINUTE, plus, utc, WINDOW_END } from "./support/time";

test("dragging with zoom enabled shows the selected period", async ({ viewer, archiver }) => {
  await viewer.open(compressedLink(inTestWindow(CURRENT.name)));
  archiver.forgetRequests();

  await viewer.control("Zoom").click();
  await viewer.dragBetweenTimes("11:03:00", "11:08:00");
  await viewer.settled();

  await viewer.expectRange("10/03/2024, 11:03:00", "10/03/2024, 11:08:00");
  await viewer.expectConfig({ from: utc("14:03:00"), to: utc("14:08:00") });
  expect(archiver.dataRequests()).toEqual([
    { pv: `optimized_800(${CURRENT.name})`, from: utc("14:03:00"), to: utc("14:08:00") },
  ]);
  const labels = await viewer.timeLabels();
  expect(labels[0]).toBe("11:03:00");
  expect(labels[labels.length - 1]).toBe("11:08:00");
  await viewer.capture("zoomed");
});

test("a selection dragged from right to left gives the same period", async ({ viewer }) => {
  await viewer.open(compressedLink(inTestWindow(CURRENT.name)));

  await viewer.control("Zoom").click();
  await viewer.dragBetweenTimes("11:08:00", "11:03:00");
  await viewer.settled();

  await viewer.expectConfig({ from: utc("14:03:00"), to: utc("14:08:00") });
});

test("the selection box follows the pointer and disappears on release", async ({ page, viewer }) => {
  await viewer.open(compressedLink(inTestWindow(CURRENT.name)));
  const start = await viewer.pointAtTime("11:03:00");
  const end = await viewer.pointAtTime("11:06:00");
  const canvas = await viewer.canvasBox();
  await viewer.control("Zoom").click();
  await expect(viewer.zoomBox).toBeHidden();

  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y);

  await expect(viewer.zoomBox).toBeVisible();
  const box = await viewer.zoomBox.boundingBox();
  expect(Math.abs((box?.x ?? 0) - start.x)).toBeLessThanOrEqual(1);
  expect(Math.abs((box?.width ?? 0) - (end.x - start.x))).toBeLessThanOrEqual(3);
  expect(Math.abs((box?.height ?? 0) - canvas.height)).toBeLessThanOrEqual(3);

  await page.mouse.up();
  await expect(viewer.zoomBox).toBeHidden();
});

test("undo after a zoom restores the previous period", async ({ viewer, archiver }) => {
  await viewer.open(compressedLink(inTestWindow(CURRENT.name)));
  await viewer.control("Zoom").click();
  await viewer.dragBetweenTimes("11:03:00", "11:08:00");
  await viewer.settled();
  archiver.forgetRequests();

  await viewer.control("Undo action").click();
  await viewer.settled();

  await viewer.expectRange("10/03/2024, 11:00:00", "10/03/2024, 11:10:00");
  await viewer.expectConfig({ from: utc("14:00:00"), to: utc("14:10:00") });
  expect(archiver.dataRequests()).toEqual([
    { pv: `optimized_800(${CURRENT.name})`, from: utc("14:00:00"), to: utc("14:10:00") },
  ]);
});

test.describe("known bug: a zoom is shortened to the closest preset", () => {
  test("a two minute selection shows only its last minute", async ({ viewer }) => {
    await viewer.open(compressedLink(inTestWindow(CURRENT.name)));

    await viewer.control("Zoom").click();
    await viewer.dragBetweenTimes("11:03:00", "11:05:00");
    await viewer.settled();

    await viewer.expectRange("10/03/2024, 11:04:00", "10/03/2024, 11:05:00");
    await viewer.expectConfig({ from: utc("14:04:00"), to: utc("14:05:00") });
  });
});

test.describe("known bug: redo of a zoom only moves the time axis", () => {
  test("the address and the data stay at the period before the redo", async ({ viewer, archiver }) => {
    await viewer.open(compressedLink(inTestWindow(CURRENT.name)));
    await viewer.control("Zoom").click();
    await viewer.dragBetweenTimes("11:03:00", "11:08:00");
    await viewer.settled();
    await viewer.control("Undo action").click();
    await viewer.settled();
    archiver.forgetRequests();

    await viewer.control("Redo action").click();
    await viewer.settled();

    await viewer.expectRange("10/03/2024, 11:03:00", "10/03/2024, 11:08:00");
    await viewer.expectConfig({ from: utc("14:00:00"), to: utc("14:10:00") });
    expect(archiver.dataRequests()).toEqual([]);
  });
});

test("dragging without zoom moves the window and fetches only the missing part", async ({ viewer, archiver }) => {
  await viewer.open(compressedLink(inTestWindow(CURRENT.name)));
  archiver.forgetRequests();
  const { width } = await viewer.canvasBox();

  await viewer.dragByPixels(width / 5);
  await viewer.settled();

  await viewer.expectRange("10/03/2024, 10:58:00", "10/03/2024, 11:08:00");
  await viewer.expectConfig({ from: utc("13:58:00"), to: utc("14:08:00") });
  expect(archiver.dataRequests()).toEqual([{ pv: CURRENT.name, from: utc("13:58:00"), to: utc("14:00:00") }]);
  await viewer.expectEntries([{ name: CURRENT.name, optimised: false }]);
  await expect.poll(() => viewer.timeLabels()).toEqual(["10:58", "11:01", "11:04", "11:07"]);
  await viewer.capture("panned");
});

test.describe("known bug: a pan to the past keeps samples outside the window", () => {
  test("samples after the end remain and the old first sample is repeated", async ({ viewer }) => {
    await viewer.open(compressedLink(inTestWindow(CURRENT.name)));
    const { width } = await viewer.canvasBox();

    await viewer.dragByPixels(width / 5);
    await viewer.settled();

    const times = (await viewer.samples(CURRENT.name)).map(({ time }) => time);
    expect(times[0]).toBe("10/03/2024, 10:58:00");
    expect(times[times.length - 1]).toBe("10/03/2024, 11:10:00");
    expect(times.filter((time) => time === "10/03/2024, 11:00:00")).toHaveLength(2);
  });
});

test("the chart follows the pointer before the button is released", async ({ page, viewer, archiver }) => {
  await viewer.open(compressedLink(inTestWindow(CURRENT.name)));
  archiver.forgetRequests();
  const { x, y, width, height } = await viewer.canvasBox();

  await page.mouse.move(x + width / 2, y + height / 2);
  await page.mouse.down();
  await page.mouse.move(x + width / 2 + width / 5, y + height / 2);

  await expect.poll(() => viewer.timeLabels()).toEqual(["10:58", "11:01", "11:04", "11:07"]);
  expect(archiver.dataRequests()).toEqual([]);
  await page.mouse.up();
});

test("dragging towards the future stops at the present", async ({ page, viewer }) => {
  await page.clock.setFixedTime(plus(WINDOW_END, MINUTE));
  await viewer.open(compressedLink(inTestWindow(CURRENT.name)));
  const { width } = await viewer.canvasBox();

  await viewer.dragByPixels(-width / 5);
  await viewer.settled();

  await viewer.expectConfig({ from: utc("14:01:00"), to: utc("14:11:00") });
});

test.describe("known bug: undo after a pan does not go back", () => {
  test("the window stays where the pan left it and the variable becomes optimised", async ({ viewer }) => {
    await viewer.open(compressedLink(inTestWindow(CURRENT.name)));
    const { width } = await viewer.canvasBox();
    await viewer.dragByPixels(width / 5);
    await viewer.settled();

    await viewer.control("Undo action").click();
    await viewer.settled();

    await viewer.expectRange("10/03/2024, 10:58:00", "10/03/2024, 11:08:00");
    await viewer.expectConfig({ from: utc("13:58:00"), to: utc("14:08:00") });
    await viewer.expectEntries([{ name: CURRENT.name, optimised: true }]);
  });
});

test("undo and redo of a preset switch between both windows", async ({ viewer }) => {
  await viewer.open(compressedLink(inTestWindow(CURRENT.name)));
  await viewer.preset("1h").click();
  await viewer.settled();

  await viewer.control("Undo action").click();
  await viewer.settled();
  await viewer.expectConfig({ from: utc("14:00:00"), to: utc("14:10:00") });

  await viewer.control("Redo action").click();
  await viewer.settled();
  await viewer.expectRange("10/03/2024, 10:10:00", "10/03/2024, 11:10:00");
  await viewer.expectConfig({ from: utc("13:10:00"), to: utc("14:10:00") });
});

test("undo and redo of a removal bring the variable back and remove it again", async ({ viewer, archiver }) => {
  await viewer.open(compressedLink(inTestWindow(CURRENT.name, INJECTION.name)));
  await viewer.entry(CURRENT.name).getByRole("button", { name: "Remove" }).click();
  await viewer.expectEntries([{ name: INJECTION.name }]);
  await viewer.expectConfig({ pvs: [`${INJECTION.name}__rgba(60, 180, 75, 1.0)`] });
  expect(await viewer.plottedColors()).toEqual(["#3cb44b"]);
  archiver.forgetRequests();

  await viewer.control("Undo action").click();
  await viewer.settled();
  await viewer.expectEntries([
    { name: INJECTION.name, color: "rgb(60, 180, 75)" },
    { name: CURRENT.name, color: "rgb(0, 0, 128)" },
  ]);
  expect(archiver.dataRequests()).toEqual([{ pv: CURRENT.name, from: utc("14:00:00"), to: utc("14:10:00") }]);
  expect((await viewer.plottedColors()).sort()).toEqual(["#000080", "#3cb44b"]);

  await viewer.control("Redo action").click();
  await viewer.settled();
  await viewer.expectEntries([{ name: INJECTION.name }]);
  await viewer.expectConfig({ pvs: [`${INJECTION.name}__rgba(60, 180, 75, 1.0)`] });
});
