import { FIXED_NOW, rawData, rawMetadata, rawPoint } from "./support/fixtures";
import { loadApp } from "./support/loadApp";

describe("test environment", () => {
  it("runs in the timezone of the control room", () => {
    expect(FIXED_NOW.getHours()).toBe(12);
  });

  it("rejects archiver requests that no test has described", async () => {
    const { archiver, control } = loadApp();
    expect(control.getDatasets).toBeDefined();
    const axios = require("axios");
    await expect(axios.get("http://archiver/any")).rejects.toThrow("Unexpected archiver request");
    expect(archiver.urls()).toEqual(["http://archiver/any"]);
  });

  it("gives every test its own store and chart", () => {
    const first = loadApp();
    first.control.updateTimeWindowOnly(0);
    const second = loadApp();
    expect(first.store.getState().chart.windowTime).toBe(0);
    expect(second.store.getState().chart.windowTime).not.toBe(0);
  });

  it("plots a PV on a real chart from a described archiver", async () => {
    jest.useFakeTimers({ now: FIXED_NOW });
    const { archiver, control, store, mountChart } = loadApp();
    const chart = mountChart();
    archiver.handle(({ url }) =>
      url.includes("getMetadata")
        ? { body: rawMetadata("SI:Current") }
        : { body: rawData("SI:Current", [rawPoint("2024-03-10T14:55:00Z", 100)]) }
    );
    await control.updateStartAndEnd(FIXED_NOW);
    await control.updateRef(FIXED_NOW);
    const PlotPVs = require("../use-cases/PlotPVs").default;
    PlotPVs.plotPV({ name: "SI:Current", optimize: false, diff: false });
    await jest.advanceTimersByTimeAsync(0);
    expect(chart.data.datasets.map(({ label }) => label)).toEqual(["SI:Current"]);
    expect(store.getState().chart.datasets).toHaveLength(1);
  });
});
