import { compressedLink, inTestWindow, plainLink } from "./support/links";
import { BEAMLINE, CURRENT, INJECTION, PRESSURE } from "./support/processVariables";
import { expect, test } from "./support/test";
import { HOUR, MINUTE, NOW, plus, utc, WINDOW_END, WINDOW_START } from "./support/time";

test("a plain link plots its variables over its time range", async ({ page, viewer, archiver }) => {
  await viewer.open(plainLink(inTestWindow(CURRENT.name, PRESSURE.name)));

  await expect(page).toHaveTitle("Archiver Viewer");
  await viewer.expectRange("10/03/2024, 11:00:00", "10/03/2024, 11:10:00");
  await viewer.expectEntries([
    { name: CURRENT.name, unit: "mA", color: "rgb(0, 0, 128)", visible: true, diff: false, optimised: false },
    { name: PRESSURE.name, unit: "mBar", color: "rgb(60, 180, 75)", visible: true, diff: false, optimised: false },
  ]);
  expect(archiver.metadataRequests()).toEqual([`main ${CURRENT.name}`, `main ${PRESSURE.name}`]);
  expect(archiver.dataRequests()).toEqual([
    { pv: CURRENT.name, from: utc("14:00:00"), to: utc("14:10:00") },
    { pv: PRESSURE.name, from: utc("14:00:00"), to: utc("14:10:00") },
  ]);
  expect(await viewer.timeLabels()).toEqual(["11:00", "11:03", "11:06", "11:09"]);
  expect((await viewer.plottedColors()).sort()).toEqual(["#000080", "#3cb44b"]);
  await viewer.capture("plain-link");
});

test("the plotted samples are the ones returned by the archiver", async ({ viewer }) => {
  await viewer.open(plainLink(inTestWindow(CURRENT.name)));

  const samples = await viewer.samples(CURRENT.name);

  expect(samples).toHaveLength(61);
  expect(samples.slice(0, 3)).toEqual([
    { time: "10/03/2024, 11:00:00", value: "100.000", severity: "NO_ALARM", status: "NO_ALARM" },
    { time: "10/03/2024, 11:00:10", value: "1.010e+2", severity: "NO_ALARM", status: "NO_ALARM" },
    { time: "10/03/2024, 11:00:20", value: "1.020e+2", severity: "NO_ALARM", status: "NO_ALARM" },
  ]);
  expect(samples[60]).toEqual({
    time: "10/03/2024, 11:10:00",
    value: "100.000",
    severity: "NO_ALARM",
    status: "NO_ALARM",
  });
});

test("opening a plain link replaces the address with an equivalent compressed one", async ({ viewer }) => {
  await viewer.open(plainLink(inTestWindow(CURRENT.name)));

  await viewer.expectConfig({
    pvs: [`${CURRENT.name}__rgba(0, 0, 128, 1.0)`],
    from: WINDOW_START.toJSON(),
    to: WINDOW_END.toJSON(),
    ref: WINDOW_START.toJSON(),
  });
});

test("a plain link with percent-encoded names is accepted", async ({ viewer, archiver }) => {
  await viewer.open(plainLink(inTestWindow(encodeURIComponent(CURRENT.name))));

  await viewer.expectEntries([{ name: CURRENT.name }]);
  expect(archiver.dataRequests()).toEqual([{ pv: CURRENT.name, from: utc("14:00:00"), to: utc("14:10:00") }]);
});

test("a compressed link restores colours, optimisation and difference", async ({ viewer, archiver }) => {
  await viewer.open(
    compressedLink(
      inTestWindow(
        `optimized_200(${CURRENT.name})__rgba(1, 2, 3, 1.0)`,
        `${INJECTION.name}_diff__rgba(200, 100, 50, 1.0)`
      )
    )
  );

  await viewer.expectEntries([
    { name: CURRENT.name, color: "rgb(1, 2, 3)", optimised: true, bins: "200", diff: false },
    { name: INJECTION.name, color: "rgb(200, 100, 50)", optimised: false, bins: null, diff: true },
  ]);
  expect(archiver.dataRequests()).toEqual([
    { pv: `optimized_200(${CURRENT.name})`, from: utc("14:00:00"), to: utc("14:10:00") },
    { pv: INJECTION.name, from: utc("14:00:00"), to: utc("14:10:00") },
  ]);
  expect((await viewer.plottedColors()).sort()).toEqual(["#010203", "#c86432"]);
  await viewer.expectConfig({
    pvs: [`optimized_200(${CURRENT.name})__rgba(1, 2, 3, 1.0)`, `${INJECTION.name}_diff__rgba(200, 100, 50, 1.0)`],
  });
  await viewer.capture("compressed-link");
});

test("a link shared by a released version still opens the same view", async ({ page, viewer, archiver }) => {
  const sharedAddress =
    "/?pvConfig=A4NwvA9sAuCWC2sBeBTAJgfQEwAYcAoAxAQQGkBRAUgGZiARFeCAWgCEUBDeG4gZWggAndMwDCAV0HCAdtACUGDIIDmAIw74AjABoABFj3U9mgHQ45AMlBgSFHgyZtO3WgElpAKxQBjaCIlSKLIYaLAAZmGKKur4uDjGeHoArPG6puYWYYIQ8GC4WAAszDjUzJo4ACqaBTx4tThmeABaFgJ5OIXFpeVVNbTl9Y04LcJh7Z0lZZXVtZqDeMNAA";
  await viewer.open(sharedAddress);

  await viewer.expectEntries([
    { name: "FAKE:Demo-Beam:Stored-Current", color: "rgb(1, 2, 3)", optimised: true, bins: "200", diff: false },
    { name: "FAKE:Demo-Beam:Injected-Current", color: "rgb(200, 100, 50)", optimised: false, diff: true },
  ]);
  await viewer.expectRange("10/03/2024, 11:00:00", "10/03/2024, 11:10:00");
  expect(archiver.dataRequests().map(({ pv }) => pv)).toEqual([
    "optimized_200(FAKE:Demo-Beam:Stored-Current)",
    "FAKE:Demo-Beam:Injected-Current",
  ]);
  await expect(page).toHaveURL(sharedAddress);
});

test("a variable marked as difference shows its distance from the reference value", async ({ viewer }) => {
  const reference = utc("14:01:00");
  const parameters = [
    `pv=${CURRENT.name}_diff`,
    `from=${utc("14:00:00")}`,
    `to=${utc("14:10:00")}`,
    `ref=${reference}`,
  ];
  await viewer.open(compressedLink(parameters));

  const byTime = new Map((await viewer.samples(CURRENT.name)).map(({ time, value }) => [time, Number(value)]));

  expect(byTime.get("10/03/2024, 11:01:00")).toBe(0);
  expect(byTime.get("10/03/2024, 11:00:00")).toBeCloseTo(-4.755, 2);
  await viewer.expectConfig({ ref: reference });
});

test("reloading the address written by the viewer gives the same view", async ({ page, viewer, archiver }) => {
  await viewer.open(plainLink(inTestWindow(CURRENT.name, `optimized_800(${PRESSURE.name})`)));
  const before = { config: viewer.config(), entries: await viewer.entries(), requests: archiver.dataRequests() };
  archiver.forgetRequests();

  await page.reload();
  await viewer.settled();

  await viewer.expectEntries(before.entries);
  expect(viewer.config()).toEqual(before.config);
  expect(archiver.dataRequests()).toEqual(before.requests);
});

test("the address of an empty viewer covers the last ten minutes", async ({ page, viewer, archiver }) => {
  await page.clock.setFixedTime(NOW);
  await viewer.open("/");

  await viewer.expectRange("10/03/2024, 11:50:00", "10/03/2024, 12:00:00");
  await viewer.expectEntries([]);
  expect(archiver.requests).toEqual([]);
  expect(viewer.config()).toBeNull();
});

test("a link without dates plots the last ten minutes", async ({ page, viewer, archiver }) => {
  await page.clock.setFixedTime(NOW);
  await viewer.open(plainLink([`pv=${CURRENT.name}`]));

  await viewer.expectEntries([{ name: CURRENT.name }]);
  const range = { from: plus(NOW, -10 * MINUTE).toJSON(), to: NOW.toJSON() };
  expect(archiver.dataRequests()).toEqual([{ pv: CURRENT.name, ...range }]);
  await viewer.expectConfig(range);
});

const incompleteRanges = [
  {
    title: "only a start covers the following hour",
    dates: [`from=${utc("12:00:00")}`],
    from: "12:00:00",
    to: "13:00:00",
  },
  { title: "only an end covers the previous hour", dates: [`to=${utc("12:00:00")}`], from: "11:00:00", to: "12:00:00" },
  {
    title: "a start after its end swaps them",
    dates: [`from=${utc("13:00:00")}`, `to=${utc("12:00:00")}`],
    from: "12:00:00",
    to: "13:00:00",
  },
  {
    title: "a start equal to its end covers half an hour on each side",
    dates: [`from=${utc("12:00:00")}`, `to=${utc("12:00:00")}`],
    from: "11:30:00",
    to: "12:30:00",
  },
];

for (const { title, dates, from, to } of incompleteRanges) {
  test(`a link with ${title}`, async ({ page, viewer, archiver }) => {
    await page.clock.setFixedTime(NOW);
    await viewer.open(plainLink([`pv=${CURRENT.name}`, ...dates, `ref=${utc("12:00:00")}`]));

    expect(archiver.dataRequests()).toEqual([{ pv: CURRENT.name, from: utc(from), to: utc(to) }]);
    await viewer.expectConfig({ from: utc(from), to: utc(to) });
    expect(new Date(utc(to)).getTime() - new Date(utc(from)).getTime()).toBe(HOUR);
  });
}

test("metadata missing from the main appliance is looked up in the beamlines one", async ({ viewer, archiver }) => {
  await viewer.open(plainLink(inTestWindow(BEAMLINE.name)));

  await viewer.expectEntries([{ name: BEAMLINE.name, unit: "C" }]);
  expect(archiver.metadataRequests()).toEqual([`main ${BEAMLINE.name}`, `beamlines ${BEAMLINE.name}`]);
  expect(archiver.dataRequests()).toEqual([{ pv: BEAMLINE.name, from: utc("14:00:00"), to: utc("14:10:00") }]);
});
