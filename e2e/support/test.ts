import { expect, test as base } from "@playwright/test";
import { recordCanvasDrawing } from "./canvasRecorder";
import { ARCHIVER_HOST, FakeArchiver } from "./fakeArchiver";
import { NOW } from "./time";
import { Viewer } from "./viewer";

interface Fixtures {
  archiver: FakeArchiver;
  viewer: Viewer;
  uncaughtErrors: string[];
  onlyKnownHosts: void;
}

export const test = base.extend<Fixtures>({
  archiver: async ({}, use) => {
    await use(new FakeArchiver());
  },
  uncaughtErrors: async ({ page }, use) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await use(errors);
    expect(errors, "uncaught errors in the page").toEqual([]);
  },
  onlyKnownHosts: [
    async ({ context, baseURL, archiver }, use) => {
      const applicationHost = new URL(baseURL ?? "").host;
      const unexpectedRequests: string[] = [];
      await context.route(
        (url) => url.host !== applicationHost && url.hostname !== ARCHIVER_HOST,
        async (route) => {
          unexpectedRequests.push(route.request().url());
          await route.abort("blockedbyclient");
        }
      );
      await archiver.install(context);
      await use();
      expect(unexpectedRequests, "requests to hosts other than the archiver").toEqual([]);
    },
    { auto: true },
  ],
  viewer: async ({ page, archiver, uncaughtErrors }, use) => {
    await page.addInitScript(recordCanvasDrawing);
    await page.clock.install({ time: NOW });
    await use(new Viewer(page, archiver));
  },
});

export { expect };
