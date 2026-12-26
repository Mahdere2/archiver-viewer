import { compressedLink, inTestWindow, plainLink } from "./support/links";
import { CURRENT, FAILING, WITHOUT_OPTIMISED_DATA, WITHOUT_SAMPLES } from "./support/processVariables";
import { expect, test } from "./support/test";
import { utc } from "./support/time";

const WINDOW = { from: utc("14:00:00"), to: utc("14:10:00") };

test("a variable that fails is reported and left out while the others are plotted", async ({ viewer, archiver }) => {
  await viewer.open(plainLink(inTestWindow(FAILING.name, CURRENT.name)));

  await expect(viewer.alerts).toHaveCount(1);
  await expect(viewer.alerts).toContainText("Append PV: Fetch data");
  await expect(viewer.alerts).toContainText(`Failed to retrieve data for ${FAILING.name}`);
  await viewer.expectEntries([{ name: CURRENT.name }]);
  await viewer.expectConfig({ pvs: [`${CURRENT.name}__rgba(0, 0, 128, 1.0)`] });
  expect(archiver.dataRequests()).toEqual([
    { pv: FAILING.name, ...WINDOW },
    { pv: CURRENT.name, ...WINDOW },
  ]);
  await viewer.capture("failed-variable");
});

test("an alert disappears after a few seconds", async ({ page, viewer }) => {
  await viewer.open(plainLink(inTestWindow(FAILING.name)));
  await expect(viewer.alerts).toHaveCount(1);

  await page.clock.runFor(4000);

  await expect(viewer.alerts).toHaveCount(0);
});

test("a variable without samples is reported and not plotted", async ({ viewer }) => {
  await viewer.open(plainLink(inTestWindow(WITHOUT_SAMPLES.name)));

  await expect(viewer.alerts).toContainText(`Failed to retrieve data for ${WITHOUT_SAMPLES.name}`);
  await viewer.expectEntries([]);
  await viewer.expectConfig({ pvs: [], ...WINDOW });
});

test("a variable unknown to every appliance is reported and not plotted", async ({ viewer, archiver }) => {
  await viewer.open(plainLink(inTestWindow("FAKE:Demo-Missing:Value")));

  await expect(viewer.alerts).toContainText("Failed to retrieve data for FAKE:Demo-Missing:Value");
  await viewer.expectEntries([]);
  expect(archiver.metadataRequests()).toEqual(["main FAKE:Demo-Missing:Value", "beamlines FAKE:Demo-Missing:Value"]);
});

test("raw data is plotted when the optimised result is empty", async ({ viewer, archiver }) => {
  await viewer.open(compressedLink(inTestWindow(`optimized_800(${WITHOUT_OPTIMISED_DATA.name})`)));

  await viewer.expectEntries([{ name: WITHOUT_OPTIMISED_DATA.name, optimised: false, bins: null }]);
  expect(archiver.dataRequests()).toEqual([
    { pv: `optimized_800(${WITHOUT_OPTIMISED_DATA.name})`, ...WINDOW },
    { pv: WITHOUT_OPTIMISED_DATA.name, ...WINDOW },
  ]);
  await expect(viewer.alerts).toContainText(
    `Failed to retrieve optimized data for ${WITHOUT_OPTIMISED_DATA.name} using optimize_800`
  );
  await viewer.expectConfig({ pvs: [`${WITHOUT_OPTIMISED_DATA.name}__rgba(0, 0, 128, 1.0)`] });
  expect(await viewer.samples(WITHOUT_OPTIMISED_DATA.name)).toHaveLength(61);
});

test("a failed search is reported and opens no list", async ({ viewer, archiver }) => {
  await viewer.open(compressedLink(inTestWindow()));
  archiver.searchIsBroken = true;

  await viewer.searchFor("FAKE:*");

  await expect(viewer.alerts).toContainText("Query PV");
  await expect(viewer.alerts).toContainText(
    "Failed to search PVs using FAKE:* Error: Request failed with status code 500"
  );
  await expect(viewer.dialogOk).toBeHidden();
});

test("requests in progress are counted and animated", async ({ page, viewer, archiver }) => {
  archiver.holdReplies();
  await page.goto(plainLink(inTestWindow(CURRENT.name)));
  await expect.poll(() => archiver.metadataRequests()).toHaveLength(1);
  await expect(viewer.pendingCount).toHaveText("");

  archiver.releaseReplies();
  await viewer.settled();
  archiver.holdReplies();
  await viewer.control("Backward").click();
  await expect(viewer.pendingCount).toHaveText("1");
  await expect(viewer.loadingDots).toBeVisible();

  archiver.releaseReplies();
  await expect(viewer.pendingCount).toHaveText("");
  await expect(viewer.loadingDots).toBeHidden();
});

test.describe("known bug (issue 19): the twelfth alert is dropped", () => {
  test("a failure is not reported once eleven alerts are stored", async ({ viewer, archiver }) => {
    await viewer.open(compressedLink(inTestWindow()));
    archiver.searchIsBroken = true;
    const search = async (attempt: number) => {
      await viewer.searchFor(`attempt-${attempt}`);
      await viewer.settled();
    };

    for (let attempt = 1; attempt <= 11; attempt++) {
      await search(attempt);
      await expect(viewer.alerts.first()).toContainText(`attempt-${attempt} `);
    }
    await search(12);
    await expect(viewer.alerts.filter({ hasText: "attempt-12 " })).toHaveCount(0);

    await search(13);
    await expect(viewer.alerts.first()).toContainText("attempt-13 ");
  });
});
