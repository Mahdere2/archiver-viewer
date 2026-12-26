import { compressedLink, inTestWindow } from "./support/links";
import { CURRENT, FAST } from "./support/processVariables";
import { expect, test } from "./support/test";
import { MINUTE, NOW, plus, SECOND, utc } from "./support/time";

const PAUSED_AT = plus(NOW, MINUTE);
const ACTIVE = "rgb(128, 128, 128)";

test("auto scroll follows the present every five seconds and stops when disabled", async ({
  page,
  viewer,
  archiver,
}) => {
  await viewer.open(compressedLink(inTestWindow(CURRENT.name)));
  await page.clock.pauseAt(PAUSED_AT);
  archiver.forgetRequests();

  await viewer.control("Auto scroll").click();
  await viewer.settled();
  await viewer.expectRange("10/03/2024, 11:51:00", "10/03/2024, 12:01:00");
  await viewer.expectConfig({ from: utc("14:51:00"), to: utc("15:01:00") });
  expect(archiver.dataRequests()).toEqual([{ pv: CURRENT.name, from: utc("14:10:00"), to: utc("15:01:00") }]);
  await page.mouse.move(5, 5);
  await expect(viewer.control("Auto scroll")).toHaveCSS("color", ACTIVE);

  for (const second of ["05", "10", "15"]) {
    archiver.forgetRequests();
    await page.clock.runFor(5 * SECOND);
    await viewer.settled();
    const previous = String(Number(second) - 5).padStart(2, "0");
    await viewer.expectConfig({ from: utc(`14:51:${second}`), to: utc(`15:01:${second}`) });
    expect(archiver.dataRequests()).toEqual([
      { pv: CURRENT.name, from: utc(`15:01:${previous}`), to: utc(`15:01:${second}`) },
    ]);
  }
  await viewer.capture("auto-scroll");

  await viewer.control("Auto scroll").click();
  archiver.forgetRequests();
  await page.clock.runFor(30 * SECOND);
  await viewer.settled();
  expect(archiver.dataRequests()).toEqual([]);
  await viewer.expectConfig({ from: utc("14:51:15"), to: utc("15:01:15") });
});

test("auto scroll keeps the samples inside the moving window", async ({ page, viewer }) => {
  await viewer.open(compressedLink(inTestWindow(CURRENT.name)));
  await page.clock.pauseAt(PAUSED_AT);
  await viewer.control("Auto scroll").click();
  await viewer.settled();
  await page.clock.runFor(5 * SECOND);
  await viewer.settled();

  const times = (await viewer.samples(CURRENT.name)).map(({ time }) => time);

  expect(times[0]).toBe("10/03/2024, 11:51:05");
  expect(times[times.length - 1]).toBe("10/03/2024, 12:01:05");
});

test("auto scroll fetches the whole window again for an optimised variable", async ({ page, viewer, archiver }) => {
  await viewer.open(compressedLink(inTestWindow(`optimized_800(${FAST.name})`)));
  await page.clock.pauseAt(PAUSED_AT);
  await viewer.control("Auto scroll").click();
  await viewer.settled();
  archiver.forgetRequests();

  await page.clock.runFor(5 * SECOND);
  await viewer.settled();

  expect(archiver.dataRequests()).toEqual([
    { pv: `optimized_800(${FAST.name})`, from: utc("14:51:05"), to: utc("15:01:05") },
  ]);
});

test("zoom, export, undo and time buttons are refused during auto scroll", async ({ page, viewer }) => {
  await viewer.open(compressedLink(inTestWindow(CURRENT.name)));
  await page.clock.pauseAt(PAUSED_AT);
  await viewer.control("Auto scroll").click();
  await viewer.settled();
  const during = viewer.config();

  await viewer.control("Zoom").click();
  await expect(viewer.alerts.first()).toContainText("Zoom disabled");
  await expect(viewer.alerts.first()).toContainText("Cannot zoom while auto update is enabled");

  await viewer.control("Export as xlsx").click();
  await expect(viewer.alerts.first()).toContainText("Cannot export data while auto is enabled");

  for (const name of ["Backward", "Forward", "Now", "Undo action", "Redo action"]) {
    await viewer.control(name).click();
  }
  await viewer.settled();
  expect(viewer.config()).toEqual(during);
});

test("choosing a short window stops auto scroll", async ({ page, viewer, archiver }) => {
  await viewer.open(compressedLink(inTestWindow(CURRENT.name)));
  await page.clock.pauseAt(PAUSED_AT);
  await viewer.control("Auto scroll").click();
  await viewer.settled();

  await viewer.preset("1h").click();
  await viewer.settled();
  archiver.forgetRequests();
  await page.clock.runFor(15 * SECOND);
  await viewer.settled();

  expect(archiver.dataRequests()).toEqual([]);
});
