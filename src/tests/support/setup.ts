import "@testing-library/jest-dom";

beforeEach(() => {
  for (const method of ["log", "info", "debug", "warn", "error"] as const) {
    jest.spyOn(console, method).mockImplementation(() => undefined);
  }
});

afterEach(() => {
  jest.restoreAllMocks();
  window.history.replaceState({}, "", "/");
  document.cookie = "singleTip=; expires=Thu, 01 Jan 1970 00:00:00 GMT";
});
