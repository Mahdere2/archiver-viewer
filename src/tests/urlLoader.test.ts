import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from "lz-string";
import { FIXED_NOW, rawData, rawMetadata, rawPoint } from "./support/fixtures";
import type { ArchiverHandler } from "./support/fakeArchiver";
import { loadApp } from "./support/loadApp";

const HOST = "http://ais-eng-srv-ca.cnpem.br";
const NAVY = "rgba(0, 0, 128, 1.0)";
const GREEN = "rgba(60, 180, 75, 1.0)";
const FROM = "2024-03-10T13:00:00.000Z";
const TO = "2024-03-10T14:00:00.000Z";
const RANGE = `from=${FROM}&to=${TO}`;
const WRITTEN_RANGE =
  "from=2024-03-10T13%3A00%3A00.000Z&to=2024-03-10T14%3A00%3A00.000Z&ref=2024-03-10T14%3A00%3A00.000Z";
const FIRST_POINT = "2024-03-10T13:10:00.000Z";
const SECOND_POINT = "2024-03-10T13:50:00.000Z";
const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

function requestedName(url: string): string {
  return /[?&]pv=(?:optimized_[^(]*\()?([^)&]*)/.exec(url)[1];
}

const answerEveryPV: ArchiverHandler = ({ url }) => {
  const name = requestedName(url);
  return url.includes("getMetadata")
    ? { body: rawMetadata(name) }
    : { body: rawData(name, [rawPoint(FIRST_POINT, 100), rawPoint(SECOND_POINT, 110)]) };
};

async function settle(): Promise<void> {
  await jest.advanceTimersByTimeAsync(0);
}

function prepareLink(search: string, answer: ArchiverHandler = answerEveryPV, now = FIXED_NOW) {
  jest.useFakeTimers({ now });
  window.history.replaceState({}, "", `/${search}`);
  const app = loadApp();
  const chart = app.mountChart();
  app.archiver.handle(answer);
  const loader = require("../controllers/UrlLoader").default as { load(): Promise<void> };
  return { ...app, chart, loader };
}

async function openLink(search: string, answer?: ArchiverHandler, now?: Date) {
  const app = prepareLink(search, answer, now);
  await app.loader.load();
  await settle();
  return app;
}

type OpenedApp = ReturnType<typeof prepareLink>;

function timesOf({ control }: OpenedApp) {
  return {
    start: control.getStart().toJSON(),
    end: control.getEnd().toJSON(),
    ref: control.getRefDiff().toJSON(),
  };
}

function plottedPVs({ store }: OpenedApp) {
  return store.getState().chart.datasets.map(({ label, backgroundColor, pv: { optimized, diff, bins } }) => ({
    label,
    color: backgroundColor,
    optimized,
    diff,
    bins,
  }));
}

function dataOf({ chart }: OpenedApp, index = 0) {
  return (chart.data.datasets[index].data as { x: Date; y: number }[]).map(({ x, y }) => [x.toJSON(), y]);
}

function alertsOf({ store }: OpenedApp) {
  return store.getState().status.entries.map(({ title, message }) => ({ title, message }));
}

function addressText(): string {
  return decompressFromEncodedURIComponent(window.location.search.replace("?pvConfig=", ""));
}

function dataUrl(pv: string, from = FROM, to = TO): string {
  return `${HOST}/retrieval/data/getData.json?pv=${pv}&from=${from}&to=${to}`;
}

function metadataUrl(pv: string): string {
  return `${HOST}/retrieval/bpl/getMetadata?pv=${pv}`;
}

afterEach(() => {
  jest.useRealTimers();
  document.body.innerHTML = "";
});

describe("choosing the interval of a link", () => {
  it("shows the last ten minutes when the link has no dates", async () => {
    const app = await openLink("");
    expect(timesOf(app)).toEqual({
      start: "2024-03-10T14:50:00.000Z",
      end: "2024-03-10T15:00:00.000Z",
      ref: "2024-03-10T15:00:00.000Z",
    });
    expect(app.archiver.urls()).toEqual([]);
    expect(window.location.search).toBe("");
  });

  it("uses the dates of the link and its end as reference", async () => {
    expect(timesOf(await openLink(`?${RANGE}`))).toEqual({ start: FROM, end: TO, ref: TO });
  });

  it("uses the reference of the link", async () => {
    expect(timesOf(await openLink(`?${RANGE}&ref=${FIRST_POINT}`))).toEqual({ start: FROM, end: TO, ref: FIRST_POINT });
  });

  it("uses the reference of a link that has no dates", async () => {
    expect(timesOf(await openLink(`?ref=${FIRST_POINT}`))).toEqual({
      start: "2024-03-10T14:50:00.000Z",
      end: "2024-03-10T15:00:00.000Z",
      ref: FIRST_POINT,
    });
  });

  it("starts one hour before a lone end date", async () => {
    const app = await openLink(`?to=${TO}`);
    expect(timesOf(app)).toEqual({ start: FROM, end: TO, ref: TO });
    expect(app.store.getState().chart.windowTime).toBe(14);
  });

  it("ends one hour after a lone start date when the link has a reference", async () => {
    const app = await openLink(`?from=${FROM}&ref=${FIRST_POINT}`);
    expect(timesOf(app)).toEqual({ start: FROM, end: TO, ref: FIRST_POINT });
    expect(app.store.getState().chart.windowTime).toBe(14);
  });

  it("adds half an hour to each side of equal dates", async () => {
    const app = await openLink(`?from=${TO}&to=${TO}`);
    expect(timesOf(app)).toEqual({ start: "2024-03-10T13:30:00.000Z", end: "2024-03-10T14:30:00.000Z", ref: TO });
    expect(app.store.getState().chart.windowTime).toBe(14);
  });

  it("swaps inverted dates and takes the earlier one as reference", async () => {
    const app = await openLink(`?from=${TO}&to=${FROM}`);
    expect(timesOf(app)).toEqual({ start: FROM, end: TO, ref: FROM });
    expect(app.store.getState().chart.windowTime).toBe(14);
  });

  it("keeps an interval in the future", async () => {
    const start = "2025-01-01T00:00:00.000Z";
    const end = "2025-01-02T00:00:00.000Z";
    expect(timesOf(await openLink(`?from=${start}&to=${end}`))).toEqual({ start, end, ref: start });
  });

  it("treats invalid dates as missing", async () => {
    expect(timesOf(await openLink(`?from=yesterday&to=${TO}`))).toEqual({ start: FROM, end: TO, ref: TO });
  });

  it("shows the interval in the store and on the time axis", async () => {
    const app = await openLink(`?${RANGE}&ref=${FIRST_POINT}`);
    const { timeStart, timeEnd, selectedTime } = app.store.getState().chart;
    expect({ timeStart, timeEnd, selectedTime }).toEqual({
      timeStart: new Date(FROM).toString(),
      timeEnd: new Date(TO).toString(),
      selectedTime: new Date(FIRST_POINT).toString(),
    });
    const { time, ticks } = app.chart.options.scales.xAxes[0];
    expect({ unit: time.unit, stepSize: time.stepSize, min: ticks.min, max: ticks.max }).toEqual({
      unit: "minute",
      stepSize: 15,
      min: new Date(FROM).toString(),
      max: new Date(TO).toString(),
    });
  });
});

describe("known bug: a link with a start date and neither end nor reference does not open", () => {
  it.each([
    ["missing", ""],
    ["invalid", "&to=tomorrow"],
  ])("fails before plotting when the end is %s", async (_description, end) => {
    const app = prepareLink(`?pv=A&from=${FROM}${end}`);
    await expect(app.loader.load()).rejects.toThrow("Cannot read properties of null (reading 'toString')");
    await settle();
    expect(app.control.getStart().toJSON()).toBe(FROM);
    expect(app.control.getEnd().toJSON()).toBe(TO);
    expect(app.archiver.urls()).toEqual([]);
    expect(plottedPVs(app)).toEqual([]);
    expect(alertsOf(app)).toEqual([]);
  });
});

describe("known bug: a lone date gives an empty interval on a day whose midnight is skipped by daylight saving", () => {
  it("starts and ends at the end date of the link", async () => {
    const now = new Date("2018-11-04T15:00:00.000Z");
    const end = "2018-11-04T14:00:00.000Z";
    const app = await openLink(`?to=${end}`, answerEveryPV, now);
    expect(timesOf(app)).toEqual({ start: end, end, ref: end });
    expect(app.store.getState().chart.windowTime).toBe(19);
  });
});

describe("choosing the window button from the interval", () => {
  const WINDOWS = [
    365 * DAY,
    270 * DAY,
    180 * DAY,
    90 * DAY,
    30 * DAY,
    14 * DAY,
    7 * DAY,
    2.5 * DAY,
    DAY,
    18 * HOUR,
    12 * HOUR,
    8 * HOUR,
    4 * HOUR,
    2 * HOUR,
    HOUR,
    30 * MINUTE,
    10 * MINUTE,
    5 * MINUTE,
    MINUTE,
    30 * SECOND,
  ];

  function windowFor(control: OpenedApp["control"], duration: number): number {
    control.setStart(new Date(FIXED_NOW.getTime() - duration));
    control.setEnd(FIXED_NOW);
    return control.getNewTimeWindow();
  }

  it("selects each window for an interval of exactly its length", () => {
    const { control } = loadApp();
    expect(WINDOWS.map((duration) => windowFor(control, duration))).toEqual(WINDOWS.map((_duration, index) => index));
  });

  it("selects the next smaller window for an interval one millisecond shorter", () => {
    const { control } = loadApp();
    expect(WINDOWS.map((duration) => windowFor(control, duration - 1))).toEqual(
      WINDOWS.map((_duration, index) => Math.min(index + 1, 19))
    );
  });

  it("selects one year for longer intervals and thirty seconds for shorter or negative ones", () => {
    const { control } = loadApp();
    expect(windowFor(control, 3650 * DAY)).toBe(0);
    expect(windowFor(control, 0)).toBe(19);
    expect(windowFor(control, -DAY)).toBe(19);
  });

  it("stores the window of the link without changing the interval of the link", async () => {
    const app = await openLink("?from=2024-03-10T11:00:00.000Z&to=2024-03-10T14:00:00.000Z");
    expect(app.store.getState().chart.windowTime).toBe(13);
    expect(app.control.getWindowTime()).toBe(13);
    expect(app.control.getIntervalTime()).toBe(2 * HOUR);
    expect(app.control.getEnd().getTime() - app.control.getStart().getTime()).toBe(3 * HOUR);
  });
});

describe("plotting the PVs of a link", () => {
  it("plots a plain PV with the first palette colour and extends its data to the interval", async () => {
    const app = await openLink(`?pv=A&${RANGE}`);
    expect(app.archiver.urls()).toEqual([metadataUrl("A"), dataUrl("A")]);
    expect(plottedPVs(app)).toEqual([{ label: "A", color: NAVY, optimized: false, diff: false, bins: 800 }]);
    expect(app.chart.data.datasets[0].borderColor).toBe(NAVY);
    expect(dataOf(app)).toEqual([
      [FROM, 100],
      [FIRST_POINT, 100],
      [SECOND_POINT, 110],
      [TO, 110],
    ]);
    expect(alertsOf(app)).toEqual([]);
  });

  it("requests the bins of an optimised PV", async () => {
    const app = await openLink(`?pv=optimized_400(A)__red&${RANGE}`);
    expect(app.archiver.urls()).toEqual([metadataUrl("A"), dataUrl("optimized_400(A)")]);
    expect(plottedPVs(app)).toEqual([{ label: "A", color: "red", optimized: true, diff: false, bins: 400 }]);
    expect(alertsOf(app).map(({ title }) => title)).toEqual(["Data is being optimized"]);
  });

  it("subtracts the value nearest to the reference inside the interval", async () => {
    const app = await openLink(`?pv=A_diff__red&${RANGE}&ref=${SECOND_POINT}`);
    expect(app.archiver.urls()).toEqual([metadataUrl("A"), dataUrl("A")]);
    expect(plottedPVs(app)).toEqual([{ label: "A", color: "red", optimized: false, diff: true, bins: 800 }]);
    expect(dataOf(app)).toEqual([
      [FROM, -10],
      [FIRST_POINT, -10],
      [SECOND_POINT, 0],
      [TO, 0],
    ]);
    expect(alertsOf(app).map(({ title }) => title)).toEqual(["Data is being differenciated"]);
  });

  it("asks the archiver for the value at a reference outside the interval", async () => {
    const reference = "2024-03-10T10:00:00.000Z";
    const referenceUrl = dataUrl("A", "2024-03-10T09:59:59.900Z", "2024-03-10T10:00:00.100Z");
    const app = await openLink(`?pv=A_diff&${RANGE}&ref=${reference}`, (request) =>
      request.url === referenceUrl ? { body: rawData("A", [rawPoint(reference, 40)]) } : answerEveryPV(request)
    );
    expect(app.archiver.urls()).toEqual([metadataUrl("A"), dataUrl("A"), referenceUrl]);
    expect(dataOf(app).map(([, value]) => value)).toEqual([60, 60, 70, 70]);
  });

  it("combines optimisation, differentiation and colour from a compressed link", async () => {
    const saved =
      "A4NwvAgg+lBODmAjAhgCgAwBoAEXsEYAmADh3wDp0BKAMlDAHtgAXASwFtWAvAUwBMoAFnTpUAISpQ+rAGYyYCFKgBsefMTwB2AKxlKtGbAbswhdIUEBadAGZL+dABV8ggKQ2II95-SURALRpmBlNzK1t7J3xtby8PET90QNgeGVCLazsHZzcPG3RY3xEkoA";
    const start = "2024-03-10T14:00:00.000Z";
    const end = "2024-03-10T15:00:00.000Z";
    const app = await openLink(`?pvConfig=${saved}`);
    expect(app.archiver.urls().sort()).toEqual(
      [metadataUrl("A"), metadataUrl("B"), dataUrl("A", start, end), dataUrl("optimized_400(B)", start, end)].sort()
    );
    expect(plottedPVs(app)).toEqual([
      { label: "A", color: NAVY, optimized: false, diff: false, bins: 800 },
      { label: "B", color: GREEN, optimized: true, diff: true, bins: 400 },
    ]);
    expect(timesOf(app)).toEqual({ start, end, ref: "2024-03-10T14:30:00.000Z" });
    expect(window.location.search).toBe(`?pvConfig=${saved}`);
  });

  it("gives palette colours to PVs whose colour is absent, empty or undefined", async () => {
    const app = await openLink(`?pv=A&pv=B__&pv=C__undefined&${RANGE}`);
    expect(plottedPVs(app).map(({ color }) => color)).toEqual([NAVY, GREEN, "rgba(230, 25, 75, 1.0)"]);
  });

  it("uses a random colour after a link has taken the next palette colour", async () => {
    jest.spyOn(Math, "random").mockReturnValue(0.5);
    const app = await openLink(`?pv=A__${NAVY}&pv=B&${RANGE}`);
    expect(plottedPVs(app).map(({ color }) => color)).toEqual([NAVY, "#800000"]);
  });

  it("sends the text NaN when an optimised PV has no bins and stores the default", async () => {
    const app = await openLink(`?pv=optimized_(A)&${RANGE}`);
    expect(app.archiver.urls()).toEqual([metadataUrl("A"), dataUrl("optimized_NaN(A)")]);
    expect(plottedPVs(app)[0].bins).toBe(800);
  });

  it("does nothing with a corrupt compressed link except show the last ten minutes", async () => {
    const app = await openLink("?pvConfig=corrupt");
    expect(app.control.getStart().toJSON()).toBe("2024-03-10T14:50:00.000Z");
    expect(app.archiver.urls()).toEqual([]);
    expect(alertsOf(app)).toEqual([]);
    expect(window.location.search).toBe("?pvConfig=corrupt");
  });

  it("rejects a link with a malformed percent sequence and leaves the interval unset", async () => {
    const app = prepareLink("?pv=100%");
    await expect(app.loader.load()).rejects.toThrow("URI malformed");
    expect(app.control.getStart()).toBeUndefined();
  });
});

describe("adding PVs from the search to an opened link", () => {
  it("adds them with the default bins, without repeating a PV that is already plotted", async () => {
    const app = await openLink(`?pv=A__red&${RANGE}`);
    app.handlers.plotSelectedPVs([
      { name: "A", optimize: false, diff: false },
      { name: "B", optimize: true, diff: false },
    ]);
    await settle();
    expect(app.archiver.urls()).toEqual([
      metadataUrl("A"),
      dataUrl("A"),
      metadataUrl("B"),
      dataUrl("optimized_800(B)"),
    ]);
    expect(addressText()).toBe(`pv=A__red&pv=optimized_800(B)__${NAVY}&${WRITTEN_RANGE}`);
  });
});

describe("rewriting the address after opening a link", () => {
  it("replaces a plain link by its compressed form", async () => {
    await openLink(`?pv=SR:A&pv=optimized_400(SR:B)_diff__red&${RANGE}`);
    expect(window.location.search).toBe(`?pvConfig=${compressToEncodedURIComponent(addressText())}`);
    expect(addressText()).toBe(`pv=SR%3AA__${NAVY}&pv=optimized_400(SR%3AB)_diff__red&${WRITTEN_RANGE}`);
  });

  it("leaves the address alone when the link has no PV", async () => {
    await openLink(`?${RANGE}`);
    expect(window.location.search).toBe(`?${RANGE}`);
  });

  it("adds one history entry for each PV", async () => {
    const entries = window.history.length;
    await openLink(`?pv=A&pv=B&pv=C&${RANGE}`);
    expect(window.history.length).toBe(entries + 3);
  });

  it("writes the name reported by the archiver", async () => {
    await openLink(`?pv=ALIAS&${RANGE}`, (request) =>
      request.url.includes("getMetadata") ? { body: rawMetadata("REAL") } : answerEveryPV(request)
    );
    expect(addressText()).toBe(`pv=REAL__${NAVY}&${WRITTEN_RANGE}`);
  });

  it("lists only the PVs that have arrived, in order of arrival", async () => {
    let releaseSlow: () => void;
    const slow = new Promise<void>((resolve) => {
      releaseSlow = resolve;
    });
    await openLink(`?pv=SLOW__red&pv=FAST__blue&${RANGE}`, async (request) => {
      if (request.url.includes("SLOW")) {
        await slow;
      }
      return answerEveryPV(request);
    });
    expect(addressText()).toBe(`pv=FAST__blue&${WRITTEN_RANGE}`);
    releaseSlow();
    await settle();
    expect(addressText()).toBe(`pv=FAST__blue&pv=SLOW__red&${WRITTEN_RANGE}`);
  });

  it("opens the rewritten address as the same chart", async () => {
    const first = await openLink(`?pv=A__red&pv=optimized_400(B)_diff__blue&${RANGE}&ref=${FIRST_POINT}`);
    const address = window.location.search;
    const second = await openLink(address);
    expect(plottedPVs(second)).toEqual(plottedPVs(first));
    expect(timesOf(second)).toEqual(timesOf(first));
    expect(window.location.search).toBe(address);
  });
});

describe("known bug: a PV that fails to load is erased from the address", () => {
  it("drops a PV without metadata and reports the failure", async () => {
    const app = await openLink(`?pv=GONE__red&pv=A__blue&${RANGE}`, (request) =>
      request.url.includes("getMetadata?pv=GONE") ? { status: 404, body: "" } : answerEveryPV(request)
    );
    expect(app.archiver.urls().filter((url) => url.includes("GONE"))).toEqual([
      metadataUrl("GONE"),
      `${HOST}/archiver-beamlines/retrieval/bpl/getMetadata?pv=GONE`,
      dataUrl("GONE"),
    ]);
    expect(plottedPVs(app).map(({ label }) => label)).toEqual(["A"]);
    expect(alertsOf(app)).toEqual([
      {
        title: "Append PV: Fetch data",
        message: `Failed to retrieve data for GONE [${new Date(FROM)}, ${new Date(TO)}]`,
      },
    ]);
    expect(addressText()).toBe(`pv=A__blue&${WRITTEN_RANGE}`);
  });

  it("drops a PV whose data request fails", async () => {
    await openLink(`?pv=A__red&${RANGE}`, (request) =>
      request.url.includes("getData") ? { status: 503, body: "" } : answerEveryPV(request)
    );
    expect(addressText()).toBe(WRITTEN_RANGE);
  });
});

describe("known bug: an optimised PV without optimised data also loses its differentiation", () => {
  it("falls back to a plain PV and writes it to the address", async () => {
    const app = await openLink(`?pv=optimized_400(A)_diff__red&${RANGE}`, (request) =>
      request.url.includes("optimized_") ? { body: rawData("A", []) } : answerEveryPV(request)
    );
    expect(app.archiver.urls()).toEqual([metadataUrl("A"), dataUrl("optimized_400(A)"), dataUrl("A")]);
    expect(plottedPVs(app)).toEqual([{ label: "A", color: "red", optimized: false, diff: false, bins: 800 }]);
    expect(dataOf(app).map(([, value]) => value)).toEqual([100, 100, 110, 110]);
    expect(alertsOf(app)).toEqual([
      {
        title: "Append PV: Fetch data",
        message: `Failed to retrieve optimized data for A using optimize_400 [${new Date(FROM)}, ${new Date(TO)}]`,
      },
    ]);
    expect(addressText()).toBe(`pv=A__red&${WRITTEN_RANGE}`);
  });
});

describe("known bug: a PV repeated in a link is drawn once but shared with the options of the last copy", () => {
  it("draws the first copy, reports the second and writes the second to the address", async () => {
    const app = await openLink(`?pv=A__red&pv=optimized_400(A)__blue&${RANGE}`);
    expect(app.archiver.urls().filter((url) => url.includes("getData"))).toEqual([
      dataUrl("A"),
      dataUrl("optimized_400(A)"),
    ]);
    expect(app.chart.data.datasets.map(({ label, borderColor }) => ({ label, borderColor }))).toEqual([
      { label: "A", borderColor: "red" },
    ]);
    expect(plottedPVs(app)).toEqual([{ label: "A", color: "red", optimized: false, diff: false, bins: 800 }]);
    expect(alertsOf(app).map(({ title }) => title)).toEqual([
      "Append PV: Fetch data",
      "Data is being optimized",
      "Data is being optimized",
    ]);
    expect(alertsOf(app)[0].message).toBe(`Failed to retrieve data for A [${new Date(FROM)}, ${new Date(TO)}]`);
    expect(addressText()).toBe(`pv=optimized_400(A)__blue&${WRITTEN_RANGE}`);
  });
});

describe("known bug (issue 18): names from a link are sent to the archiver without encoding", () => {
  it("sends reserved characters as they are", async () => {
    const app = await openLink(`?pv=A%23B%2BC&${RANGE}`);
    expect(app.archiver.urls()).toEqual([metadataUrl("A#B+C"), dataUrl("A#B+C")]);
  });
});

describe("remembering the tooltip choice", () => {
  function openWithCookie(cookie?: string) {
    jest.useFakeTimers({ now: FIXED_NOW });
    if (cookie !== undefined) {
      jest.spyOn(document, "cookie", "get").mockReturnValue(cookie);
    }
    const app = loadApp();
    const chart = app.mountChart();
    return { ...app, chart };
  }

  it.each([
    ["no cookie", "", true, "nearest", 5],
    ["true", "singleTip=true", true, "nearest", 5],
    ["false", "singleTip=false", false, "cursor", 0],
    ["any other value", "singleTip=1", false, "cursor", 0],
  ])("starts from %s", (_description, cookie, enabled, position, size) => {
    const { control, store, chart } = openWithCookie(cookie);
    const { tooltips, elements } = chart.options;
    expect(control.isSingleTipEnabled()).toBe(enabled);
    expect(store.getState().chart.singleTooltip).toBe(enabled);
    expect([tooltips.position, tooltips.mode, tooltips.caretSize, elements.point.hoverRadius]).toEqual([
      position,
      "nearest",
      size,
      size,
    ]);
  });

  it("writes each toggle in a cookie that lasts one day", async () => {
    const write = jest.spyOn(document, "cookie", "set");
    const { handlers, control } = openWithCookie();
    await handlers.singleTipHandler();
    expect(control.isSingleTipEnabled()).toBe(false);
    await handlers.singleTipHandler();
    expect(control.isSingleTipEnabled()).toBe(true);
    expect(write.mock.calls).toEqual([
      ["singleTip=false; expires=Mon, 11 Mar 2024 15:00:00 GMT; SameSite=Strict"],
      ["singleTip=true; expires=Mon, 11 Mar 2024 15:00:00 GMT; SameSite=Strict"],
    ]);
  });

  it("keeps the choice when the application is opened again", async () => {
    const first = loadApp();
    first.mountChart();
    await first.handlers.singleTipHandler();
    const second = loadApp();
    second.mountChart();
    expect(second.control.isSingleTipEnabled()).toBe(false);
  });
});
