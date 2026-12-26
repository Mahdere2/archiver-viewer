import type { DataAxis, DatasetInfo } from "../entities/Chart/ChartJS";
import { loadApp } from "./support/loadApp";
import { FIXED_NOW } from "./support/fixtures";

type Dispatchers = typeof import("../utility/Dispatchers");
type App = ReturnType<typeof loadApp>;

const axis = (id: string, extra: Partial<DataAxis> = {}): DataAxis => ({
  id,
  counter: 1,
  ticksPrecision: 3,
  display: true,
  type: "linear",
  position: "left",
  scaleLabel: { display: true, labelString: id },
  ...extra,
});

const dataset = (label: string, yAxisID = "mA"): DatasetInfo => ({
  label,
  yAxisID,
  backgroundColor: "red",
  borderColor: "red",
  visible: true,
  pv: { precision: 3, optimized: false, diff: false, bins: 800, desc: "", egu: yAxisID, metadata: null },
});

let app: App;
let dispatchers: Dispatchers;

const chartState = () => app.store.getState().chart;
const searchState = () => app.store.getState().search;
const shortcutState = () => app.store.getState().shortcuts;
const alerts = () => app.store.getState().status.entries;
const trackedKeys = () => {
  const { stKey, ndKey, rdKey } = shortcutState();
  return [stKey, ndKey, rdKey];
};

beforeEach(() => {
  jest.useFakeTimers({ now: FIXED_NOW });
  app = loadApp();
  dispatchers = require("../utility/Dispatchers");
});

afterEach(() => {
  jest.useRealTimers();
});

describe("initial state", () => {
  it("starts with an empty chart, no requests, no results, no alerts and no keys", () => {
    expect(app.store.getState()).toEqual({
      chart: {
        autoScroll: false,
        dataAxis: [],
        datasets: [],
        singleTooltip: true,
        timeEnd: null,
        timeReferenceEnd: true,
        timeStart: null,
        windowTime: 15,
        interval: 1800000,
        zooming: false,
        selectedTime: null,
      },
      requests: { pending: 0, error: "", errorDateString: "" },
      search: { visible: false, results: {} },
      status: { entries: [] },
      shortcuts: { stKey: null, ndKey: null, rdKey: null, info: false },
    });
  });
});

describe("chart axes", () => {
  it("adds an axis with automatic limits", () => {
    dispatchers.ChartDispatcher.addAxisY(axis("mA"));
    expect(chartState().dataAxis).toEqual([
      { ...axis("mA"), isLog: false, yLimitManual: false, yMax: null, yMin: null },
    ]);
  });

  it("marks an axis that arrives as logarithmic", () => {
    dispatchers.ChartDispatcher.addAxisY(axis("mBar", { type: "logarithmic" }));
    expect(chartState().dataAxis[0]).toMatchObject({ id: "mBar", type: "logarithmic", isLog: true });
  });

  it("switches only the named axis between logarithmic and linear", () => {
    dispatchers.ChartDispatcher.addAxisY(axis("mA"));
    dispatchers.ChartDispatcher.addAxisY(axis("V"));
    const summary = () => chartState().dataAxis.map(({ id, type, isLog }) => [id, type, isLog]);

    dispatchers.ChartDispatcher.setAxisYType("V", "logarithmic");
    expect(summary()).toEqual([
      ["mA", "linear", false],
      ["V", "logarithmic", true],
    ]);

    dispatchers.ChartDispatcher.setAxisYType("V", "linear");
    expect(summary()).toEqual([
      ["mA", "linear", false],
      ["V", "linear", false],
    ]);
  });

  it("stores limits only on the named axis", () => {
    dispatchers.ChartDispatcher.addAxisY(axis("mA"));
    dispatchers.ChartDispatcher.addAxisY(axis("V"));
    dispatchers.ChartDispatcher.setAxisYLimitMin("V", -5);
    dispatchers.ChartDispatcher.setAxisYLimitMax("V", 25);
    expect(chartState().dataAxis.map(({ id, yMin, yMax }) => [id, yMin, yMax])).toEqual([
      ["mA", null, null],
      ["V", -5, 25],
    ]);
  });

  it("clears the stored limits whenever manual limits are switched on or off", () => {
    dispatchers.ChartDispatcher.addAxisY(axis("mA"));
    dispatchers.ChartDispatcher.addAxisY(axis("V"));
    for (const manual of [true, false]) {
      dispatchers.ChartDispatcher.setAxisYLimitMin("mA", 1);
      dispatchers.ChartDispatcher.setAxisYLimitMax("mA", 2);
      dispatchers.ChartDispatcher.setAxisYLimitManual("mA", manual);
      expect(chartState().dataAxis[0]).toMatchObject({ yLimitManual: manual, yMin: "", yMax: "" });
    }
    expect(chartState().dataAxis[1]).toMatchObject({ yLimitManual: false, yMin: null, yMax: null });
  });

  it("removes only the named axis and ignores an unknown one", () => {
    const { actions } = require("../features/chart") as typeof import("../features/chart");
    ["mA", "V", "K"].forEach((id) => dispatchers.ChartDispatcher.addAxisY(axis(id)));

    app.store.dispatch(actions.doRemoveDataAxis("V"));
    expect(chartState().dataAxis.map(({ id }) => id)).toEqual(["mA", "K"]);

    app.store.dispatch(actions.doRemoveDataAxis("unknown"));
    expect(chartState().dataAxis.map(({ id }) => id)).toEqual(["mA", "K"]);
  });
});

describe("chart datasets", () => {
  beforeEach(() => {
    ["mA", "V"].forEach((id) => dispatchers.ChartDispatcher.addAxisY(axis(id)));
    dispatchers.ChartDispatcher.addDataset(dataset("A", "mA"));
    dispatchers.ChartDispatcher.addDataset(dataset("B", "V"));
    dispatchers.ChartDispatcher.addDataset(dataset("C", "V"));
  });

  it("keeps the datasets in the order they were added", () => {
    expect(chartState().datasets).toEqual([dataset("A", "mA"), dataset("B", "V"), dataset("C", "V")]);
  });

  it("leaves the PV settings of the caller independent from the store", () => {
    const original = dataset("D");
    dispatchers.ChartDispatcher.addDataset(original);
    original.pv.optimized = true;
    expect(chartState().datasets[3].pv.optimized).toBe(false);
  });

  it("changes visibility, optimisation and difference only on the dataset at the given index", () => {
    dispatchers.ChartDispatcher.setDatasetVisible(1, false);
    dispatchers.ChartDispatcher.setDatasetOptimized(2, true);
    dispatchers.ChartDispatcher.setDatasetDiff(0, true);
    expect(chartState().datasets.map(({ visible, pv }) => [visible, pv.optimized, pv.diff])).toEqual([
      [true, false, true],
      [false, false, false],
      [true, true, false],
    ]);
  });

  it("throws when a change names an index that does not exist", () => {
    expect(() => dispatchers.ChartDispatcher.setDatasetVisible(9, false)).toThrow(TypeError);
  });

  it("keeps the axis when a dataset is removed without naming one", () => {
    dispatchers.ChartDispatcher.doRemoveDataset(1, null);
    expect(chartState().datasets.map(({ label }) => label)).toEqual(["A", "C"]);
    expect(chartState().dataAxis.map(({ id }) => id)).toEqual(["mA", "V"]);
  });

  it("removes the named axis together with the dataset", () => {
    dispatchers.ChartDispatcher.doRemoveDataset(0, "mA");
    expect(chartState().datasets.map(({ label }) => label)).toEqual(["B", "C"]);
    expect(chartState().dataAxis.map(({ id }) => id)).toEqual(["V"]);
  });

  it("removes the dataset even if the named axis is unknown", () => {
    dispatchers.ChartDispatcher.doRemoveDataset(0, "unknown");
    expect(chartState().datasets.map(({ label }) => label)).toEqual(["B", "C"]);
    expect(chartState().dataAxis.map(({ id }) => id)).toEqual(["mA", "V"]);
  });
});

describe("chart settings", () => {
  it("stores each setting in its own field", () => {
    const before = chartState();
    dispatchers.ChartDispatcher.setWindowTime(3);
    dispatchers.ChartDispatcher.setInterval(4500);
    dispatchers.ChartDispatcher.setAutoScroll(true);
    dispatchers.ChartDispatcher.setZooming(true);
    dispatchers.ChartDispatcher.setSingleTooltipEnabled(false);
    dispatchers.ChartDispatcher.setTimeReferenceEnd(false);
    expect(chartState()).toEqual({
      ...before,
      windowTime: 3,
      interval: 4500,
      autoScroll: true,
      zooming: true,
      singleTooltip: false,
      timeReferenceEnd: false,
    });
  });

  it("stores start, end and reference times as text without milliseconds", () => {
    const start = new Date("2024-03-10T14:00:00.789Z");
    const end = new Date("2024-03-10T15:00:01.000Z");
    const reference = new Date("2024-03-10T14:30:02.000Z");
    dispatchers.ChartDispatcher.setTimeStart(start);
    dispatchers.ChartDispatcher.setTimeEnd(end);
    dispatchers.ChartDispatcher.setSelectedTime(reference);

    const { timeStart, timeEnd, selectedTime } = chartState();
    expect([timeStart, timeEnd, selectedTime]).toEqual([start.toString(), end.toString(), reference.toString()]);
    expect(new Date(timeStart).toISOString()).toBe("2024-03-10T14:00:00.000Z");
  });

  it("rejects a missing time", () => {
    expect(() => dispatchers.ChartDispatcher.setTimeStart(null)).toThrow(TypeError);
  });
});

describe("pending requests", () => {
  it("counts requests up and down", () => {
    const { RequestsDispatcher } = dispatchers;
    RequestsDispatcher.IncrementActiveRequests();
    RequestsDispatcher.IncrementActiveRequests();
    expect(app.store.getState().requests.pending).toBe(2);
    RequestsDispatcher.DecrementActiveRequests();
    expect(app.store.getState().requests.pending).toBe(1);
  });

  it("goes below zero when more requests end than started", () => {
    dispatchers.RequestsDispatcher.DecrementActiveRequests();
    expect(app.store.getState().requests.pending).toBe(-1);
  });
});

describe("search results", () => {
  const selection = () => Object.values(searchState().results).map(({ pvName, selected }) => [pvName, selected]);

  beforeEach(() => {
    dispatchers.SearchDispatcher.setSearchResults([
      { pvName: "A", EGU: "mA", optimize: true, selected: true },
      { pvName: "B", EGU: "V", optimize: false },
    ]);
  });

  it("indexes results by PV name and starts with none selected", () => {
    expect(searchState().results).toEqual({
      A: { pvName: "A", EGU: "mA", optimize: true, selected: false },
      B: { pvName: "B", EGU: "V", optimize: false, selected: false },
    });
  });

  it("discards the previous results when new ones arrive", () => {
    dispatchers.SearchDispatcher.doSelectAllResults();
    dispatchers.SearchDispatcher.setSearchResults([{ pvName: "C" }]);
    expect(searchState().results).toEqual({ C: { pvName: "C", selected: false } });
  });

  it("keeps the last entry when a PV name is repeated", () => {
    dispatchers.SearchDispatcher.setSearchResults([
      { pvName: "A", EGU: "mA" },
      { pvName: "A", EGU: "V" },
    ]);
    expect(searchState().results).toEqual({ A: { pvName: "A", EGU: "V", selected: false } });
  });

  it("selects one, all and none", () => {
    dispatchers.SearchDispatcher.doSelectSearchResults({ pvName: "B", selected: true });
    expect(selection()).toEqual([
      ["A", false],
      ["B", true],
    ]);
    dispatchers.SearchDispatcher.doSelectAllResults();
    expect(selection()).toEqual([
      ["A", true],
      ["B", true],
    ]);
    dispatchers.SearchDispatcher.doDeselectAllResults();
    expect(selection()).toEqual([
      ["A", false],
      ["B", false],
    ]);
  });

  it("changes optimisation and difference only on the named PV", () => {
    dispatchers.SearchDispatcher.doSelectOptimizeResult({ pvName: "A", optimize: false });
    dispatchers.SearchDispatcher.doSelectDiffResult({ pvName: "B", diff: true });
    expect(searchState().results.A).toEqual({ pvName: "A", EGU: "mA", optimize: false, selected: false });
    expect(searchState().results.B).toEqual({ pvName: "B", EGU: "V", optimize: false, diff: true, selected: false });
  });

  it("throws when a selection names a PV that is not in the results", () => {
    expect(() => dispatchers.SearchDispatcher.doSelectSearchResults({ pvName: "Z", selected: true })).toThrow(
      TypeError
    );
  });

  it("shows and hides without touching the results", () => {
    const { results } = searchState();
    dispatchers.SearchDispatcher.setSearchResultsVisible(true);
    expect(searchState()).toEqual({ visible: true, results });
    dispatchers.SearchDispatcher.setSearchResultsVisible(false);
    expect(searchState()).toEqual({ visible: false, results });
  });
});

describe("keyboard shortcut keys", () => {
  const press = (...keys: string[]) => keys.forEach((key) => dispatchers.ShortcutsDispatcher.KeyPress(key));
  const release = (...keys: string[]) => keys.forEach((key) => dispatchers.ShortcutsDispatcher.KeyRelease(key));

  it("keeps the newest key first", () => {
    press("Shift");
    expect(trackedKeys()).toEqual(["Shift", null, null]);
    press("R");
    expect(trackedKeys()).toEqual(["R", "Shift", null]);
    press("x");
    expect(trackedKeys()).toEqual(["x", "R", "Shift"]);
  });

  it("forgets the oldest key when a fourth is pressed", () => {
    press("a", "b", "c", "d");
    expect(trackedKeys()).toEqual(["d", "c", "b"]);
  });

  it.each(["a", "b", "c"])("ignores the repeated events of %s while a, b and c are held down", (key) => {
    press("a", "b", "c");
    press(key);
    expect(trackedKeys()).toEqual(["c", "b", "a"]);
  });

  it.each([
    ["newest", "c", ["b", "a", ""]],
    ["middle", "b", ["c", "a", ""]],
    ["oldest", "a", ["c", "b", ""]],
    ["unknown", "z", ["c", "b", "a"]],
  ])("closes the gap when the %s key is released", (_position, key, expected) => {
    press("a", "b", "c");
    release(key);
    expect(trackedKeys()).toEqual(expected);
  });

  it("tracks nothing after every key is released", () => {
    press("a", "b");
    release("a", "b");
    expect(trackedKeys().filter(Boolean)).toEqual([]);
  });

  it("opens and closes the shortcut information without touching the keys", () => {
    press("a");
    dispatchers.ShortcutsDispatcher.setInfoVisible(true);
    expect(shortcutState()).toEqual({ stKey: "a", ndKey: null, rdKey: null, info: true });
    dispatchers.ShortcutsDispatcher.setInfoVisible(false);
    expect(shortcutState().info).toBe(false);
  });

  describe("known bug: releasing Shift before the letter leaves the letter held", () => {
    it("records the next Shift and letter in the wrong order", () => {
      press("Shift", "R");
      release("Shift", "r");
      expect(trackedKeys()).toEqual(["R", null, ""]);

      press("Shift", "R");
      expect(trackedKeys()).toEqual(["Shift", "R", null]);
    });
  });
});

describe("alerts", () => {
  const raise = (count: number) => {
    for (let i = 1; i <= count; i++) {
      dispatchers.StatusDispatcher.Info(`title ${i}`, `message ${i}`);
    }
  };
  const titles = () => alerts().map(({ title }) => title);
  const titlesBetween = (first: number, last: number) =>
    Array.from({ length: last - first + 1 }, (_, i) => `title ${first + i}`);

  it("records level, text, time and an increasing id", () => {
    dispatchers.StatusDispatcher.Info("a", "first");
    dispatchers.StatusDispatcher.Warning("b", "second");
    jest.setSystemTime(new Date("2024-03-10T15:00:07.000Z"));
    dispatchers.StatusDispatcher.Error("c", "third");
    const dateString = FIXED_NOW.toString();
    const laterDateString = new Date("2024-03-10T15:00:07.000Z").toString();
    expect(alerts()).toEqual([
      { id: 1, level: "info", title: "a", message: "first", dateString },
      { id: 2, level: "warn", title: "b", message: "second", dateString },
      { id: 3, level: "error", title: "c", message: "third", dateString: laterDateString },
    ]);
  });

  it("keeps up to eleven alerts", () => {
    raise(11);
    expect(titles()).toEqual(titlesBetween(1, 11));
  });

  describe("known bug (issue 19): alerts are dropped when the list is full", () => {
    it("discards both the oldest alert and the new one", () => {
      raise(12);
      expect(titles()).toEqual(titlesBetween(2, 11));
    });

    it("loses every second alert from then on", () => {
      raise(15);
      expect(titles()).toEqual([...titlesBetween(3, 11), "title 13", "title 15"]);
    });
  });
});
