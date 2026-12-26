import { compressedLink, inTestWindow } from "./support/links";
import { CURRENT, MODE } from "./support/processVariables";
import { expect, test } from "./support/test";
import { DAY, displayed, HOUR, MINUTE, NOW, plus, SECOND, utc, WINDOW_END } from "./support/time";

const PRESETS: { text: string; milliseconds: number }[] = [
  { text: "1Y", milliseconds: 365 * DAY },
  { text: "9M", milliseconds: 270 * DAY },
  { text: "6M", milliseconds: 180 * DAY },
  { text: "3M", milliseconds: 90 * DAY },
  { text: "1M", milliseconds: 30 * DAY },
  { text: "2w", milliseconds: 14 * DAY },
  { text: "1w", milliseconds: 7 * DAY },
  { text: "2.5d", milliseconds: 2.5 * DAY },
  { text: "1d", milliseconds: DAY },
  { text: "18h", milliseconds: 18 * HOUR },
  { text: "12h", milliseconds: 12 * HOUR },
  { text: "8h", milliseconds: 8 * HOUR },
  { text: "4h", milliseconds: 4 * HOUR },
  { text: "2h", milliseconds: 2 * HOUR },
  { text: "1h", milliseconds: HOUR },
  { text: "30m", milliseconds: 30 * MINUTE },
  { text: "10m", milliseconds: 10 * MINUTE },
  { text: "5m", milliseconds: 5 * MINUTE },
  { text: "1m", milliseconds: MINUTE },
  { text: "30s", milliseconds: 30 * SECOND },
];

test("every preset keeps the end and moves the start", async ({ viewer, archiver }) => {
  await viewer.open(compressedLink(inTestWindow(CURRENT.name)));

  for (const { text, milliseconds } of PRESETS) {
    archiver.forgetRequests();
    await viewer.preset(text).click();
    await viewer.settled();

    const start = plus(WINDOW_END, -milliseconds);
    await viewer.expectRange(displayed(start), "10/03/2024, 11:10:00");
    await viewer.expectConfig({ from: start.toJSON(), to: WINDOW_END.toJSON() });
    expect(archiver.dataRequests(), text).toEqual([
      { pv: `optimized_800(${CURRENT.name})`, from: start.toJSON(), to: WINDOW_END.toJSON() },
    ]);
    await expect(viewer.preset(text)).toHaveCSS("font-weight", "700");
  }
});

test("the time axis follows the chosen preset", async ({ viewer }) => {
  await viewer.open(compressedLink(inTestWindow(CURRENT.name)));

  await viewer.preset("1h").click();
  await viewer.settled();

  await expect.poll(() => viewer.timeLabels()).toEqual(["10:10", "10:25", "10:40", "10:55", "11:10"]);
  expect(await viewer.plottedColors()).toEqual(["#000080"]);
  await viewer.capture("preset-one-hour");
});

test.describe("known bug (issue 16): changing the window optimises every variable", () => {
  test("a preset marks a slow variable and an enum as optimised", async ({ viewer, archiver }) => {
    await viewer.open(compressedLink(inTestWindow(CURRENT.name, MODE.name)));
    await viewer.expectEntries([{ optimised: false }, { optimised: false }]);
    archiver.forgetRequests();

    await viewer.preset("5m").click();
    await viewer.settled();

    await viewer.expectEntries([
      { name: CURRENT.name, optimised: true, bins: "800" },
      { name: MODE.name, optimised: true, bins: "800" },
    ]);
    expect(archiver.dataRequests().map(({ pv }) => pv)).toEqual([
      `optimized_800(${CURRENT.name})`,
      `optimized_800(${MODE.name})`,
    ]);
    await expect(viewer.alerts.first()).toContainText("Data is being optimized");
  });
});

test("a custom interval is applied with Enter", async ({ viewer, archiver }) => {
  await viewer.open(compressedLink(inTestWindow(CURRENT.name)));
  await expect(viewer.intervalValue).toHaveValue("10");
  await expect(viewer.intervalUnit).toHaveValue("minute");
  archiver.forgetRequests();

  await viewer.intervalValue.fill("25");
  await viewer.intervalValue.press("Enter");
  await viewer.settled();

  await viewer.expectRange("10/03/2024, 10:45:00", "10/03/2024, 11:10:00");
  await viewer.expectConfig({ from: utc("13:45:00"), to: utc("14:10:00") });
  expect(archiver.dataRequests()).toEqual([
    { pv: `optimized_800(${CURRENT.name})`, from: utc("13:45:00"), to: utc("14:10:00") },
  ]);
  await expect(viewer.preset("10m")).toHaveCSS("font-weight", "500");
});

test("a custom interval is applied when its unit changes", async ({ viewer, archiver }) => {
  await viewer.open(compressedLink(inTestWindow(CURRENT.name)));
  archiver.forgetRequests();

  await viewer.intervalUnit.selectOption("hour");
  await viewer.settled();

  await viewer.expectRange("10/03/2024, 01:10:00", "10/03/2024, 11:10:00");
  await viewer.expectConfig({ from: utc("04:10:00"), to: utc("14:10:00") });
  expect(archiver.dataRequests()).toEqual([
    { pv: `optimized_800(${CURRENT.name})`, from: utc("04:10:00"), to: utc("14:10:00") },
  ]);
});

test("backward and forward move by one window without changing the options", async ({ viewer, archiver }) => {
  await viewer.open(compressedLink(inTestWindow(CURRENT.name)));
  archiver.forgetRequests();

  await viewer.control("Backward").click();
  await viewer.settled();
  await viewer.expectRange("10/03/2024, 10:50:00", "10/03/2024, 11:00:00");
  await viewer.expectConfig({ from: utc("13:50:00"), to: utc("14:00:00") });
  await expect.poll(() => viewer.timeLabels()).toEqual(["10:50", "10:53", "10:56", "10:59"]);

  await viewer.control("Forward").click();
  await viewer.settled();
  await viewer.expectRange("10/03/2024, 11:00:00", "10/03/2024, 11:10:00");
  await viewer.expectConfig({ from: utc("14:00:00"), to: utc("14:10:00") });

  expect(archiver.dataRequests()).toEqual([
    { pv: CURRENT.name, from: utc("13:50:00"), to: utc("14:00:00") },
    { pv: CURRENT.name, from: utc("14:00:00"), to: utc("14:10:00") },
  ]);
  await viewer.expectEntries([{ name: CURRENT.name, optimised: false }]);
});

test("forward stops at the present", async ({ page, viewer, archiver }) => {
  await page.clock.setFixedTime(plus(WINDOW_END, 4 * MINUTE));
  await viewer.open(compressedLink(inTestWindow(CURRENT.name)));
  archiver.forgetRequests();

  await viewer.control("Forward").click();
  await viewer.settled();

  await viewer.expectConfig({ from: utc("14:04:00"), to: utc("14:14:00") });
  expect(archiver.dataRequests()).toEqual([{ pv: CURRENT.name, from: utc("14:04:00"), to: utc("14:14:00") }]);
});

test("now moves the end of the window to the present", async ({ page, viewer, archiver }) => {
  await page.clock.setFixedTime(NOW);
  await viewer.open(compressedLink(inTestWindow(CURRENT.name)));
  archiver.forgetRequests();

  await viewer.control("Now").click();
  await viewer.settled();

  await viewer.expectRange("10/03/2024, 11:50:00", "10/03/2024, 12:00:00");
  await viewer.expectConfig({ from: utc("14:50:00"), to: utc("15:00:00") });
  expect(archiver.dataRequests()).toEqual([{ pv: CURRENT.name, from: utc("14:50:00"), to: utc("15:00:00") }]);
});

test("with the start as reference a preset keeps the start and moves the end", async ({ viewer }) => {
  await viewer.open(compressedLink(inTestWindow(CURRENT.name)));

  await viewer.timeReference.selectOption("Start");
  await expect(viewer.dateInput).toHaveValue("10/03/24 11:00:00");
  await viewer.preset("30m").click();
  await viewer.settled();

  await viewer.expectRange("10/03/2024, 11:00:00", "10/03/2024, 11:30:00");
  await viewer.expectConfig({ from: utc("14:00:00"), to: utc("14:30:00") });
});

test("with the start as reference a preset never goes past the present", async ({ page, viewer }) => {
  await page.clock.setFixedTime(NOW);
  await viewer.open(compressedLink(inTestWindow(CURRENT.name)));

  await viewer.timeReference.selectOption("Start");
  await viewer.preset("2h").click();
  await viewer.settled();

  await viewer.expectConfig({ from: utc("14:00:00"), to: utc("15:00:00") });
});

test("typing a date moves the end of the window", async ({ viewer, archiver }) => {
  await viewer.open(compressedLink(inTestWindow(CURRENT.name)));
  archiver.forgetRequests();

  await viewer.dateInput.fill("10/03/24 09:30:00");
  await viewer.dateInput.press("Enter");
  await viewer.settled();

  await viewer.expectRange("10/03/2024, 09:20:00", "10/03/2024, 09:30:00");
  await viewer.expectConfig({ from: utc("12:20:00"), to: utc("12:30:00") });
  expect(archiver.dataRequests().pop()).toEqual({ pv: CURRENT.name, from: utc("12:20:00"), to: utc("12:30:00") });
});
