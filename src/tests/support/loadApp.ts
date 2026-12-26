import type { FakeArchiver } from "./fakeArchiver";

export function loadApp() {
  jest.resetModules();
  const axios = require("axios");
  const { installFakeArchiver } = require("./fakeArchiver");
  const ChartJS = require("chart.js");
  const { options } = require("../../components/LineChart/config");
  const control = require("../../entities/Chart").default as typeof import("../../entities/Chart").default;
  const store = require("../../store").default as typeof import("../../store").default;
  const handlers = require("../../controllers/handlers").default as typeof import("../../controllers/handlers").default;
  const archiver = installFakeArchiver(axios) as FakeArchiver;

  const mountChart = () => {
    const canvas = document.createElement("canvas");
    document.body.appendChild(canvas);
    const chart = new ChartJS(canvas, { type: "line", options });
    control.init(chart);
    return chart as import("chart.js");
  };

  return { archiver, control, store, handlers, mountChart };
}
