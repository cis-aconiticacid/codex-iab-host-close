import assert from "node:assert/strict";
import test from "node:test";

import { closeGuestFromHost } from "./host-owned-close.mjs";
import { patchDesktopMainBundle } from "./patch-bundle.mjs";

test("host close does not wait for renderer acknowledgement", () => {
  const calls = [];
  const neverAcknowledged = new Promise(() => {});
  const closed = closeGuestFromHost({
    finalizeClosedTeardown(teardownId) {
      calls.push(["finalize", teardownId]);
      return true;
    },
    notifyRenderer() {
      calls.push(["notify"]);
      return neverAcknowledged;
    },
    teardownId: "teardown-1",
    webContents: {
      close(options) {
        calls.push(["close", options]);
      },
      isDestroyed() {
        return false;
      },
    },
  });

  assert.equal(closed, true);
  assert.deepEqual(calls, [
    ["finalize", "teardown-1"],
    ["close", { waitForBeforeUnload: false }],
    ["notify"],
  ]);
});

test("host close leaves a neighboring guest alone", () => {
  const openGuests = new Set(["target", "neighbor"]);
  let targetCloseCount = 0;
  let neighborCloseCount = 0;

  const closed = closeGuestFromHost({
    finalizeClosedTeardown() {
      return openGuests.delete("target");
    },
    notifyRenderer() {},
    teardownId: "target",
    webContents: {
      close() {
        targetCloseCount += 1;
      },
      isDestroyed() {
        return false;
      },
    },
  });

  assert.equal(closed, true);
  assert.equal(targetCloseCount, 1);
  assert.equal(neighborCloseCount, 0);
  assert.deepEqual([...openGuests], ["neighbor"]);
});

test("stale or duplicate close is idempotent", () => {
  let closeCount = 0;
  let notifyCount = 0;
  const closed = closeGuestFromHost({
    finalizeClosedTeardown() {
      return false;
    },
    notifyRenderer() {
      notifyCount += 1;
    },
    teardownId: "stale",
    webContents: {
      close() {
        closeCount += 1;
      },
      isDestroyed() {
        return false;
      },
    },
  });

  assert.equal(closed, false);
  assert.equal(closeCount, 0);
  assert.equal(notifyCount, 0);
});

test("an already destroyed guest still finalizes host state", () => {
  const calls = [];
  const closed = closeGuestFromHost({
    finalizeClosedTeardown() {
      calls.push("finalize");
      return true;
    },
    notifyRenderer() {
      calls.push("notify");
    },
    teardownId: "teardown-2",
    webContents: {
      close() {
        calls.push("close");
      },
      isDestroyed() {
        return true;
      },
    },
  });

  assert.equal(closed, true);
  assert.deepEqual(calls, ["finalize", "notify"]);
});

test("bundle patch changes only the three intended fingerprints", () => {
  const source = [
    "return r==null?!1:(this.windowManager.sendMessageToWebContents(n.windowState.owner,r),!0)",
    "this.options.windowManager.sendMessageToWebContents(e.owner,{type:`browser-sidebar-destroy-webview`,browserTabId:n.browserTabId,conversationId:t,mountGeneration:n.mountGeneration,reason:r,teardownId:a})}finalizeThreadTeardown",
    "t!=null&&!t.isDestroyed()&&t.close()}removeClosedThreadState",
  ].join(";");

  const patched = patchDesktopMainBundle(source);

  assert.match(patched, /this\.closePage\(n\.windowState\.owner/);
  assert.match(patched, /r===`closed`&&this\.finalizeThreadTeardown/);
  assert.match(patched, /close\(\{waitForBeforeUnload:!1\}\)/);
  assert.throws(
    () => patchDesktopMainBundle(patched),
    /already contains the patch/,
  );
});

test("bundle patch fails closed when the release fingerprint drifts", () => {
  assert.throws(
    () => patchDesktopMainBundle("different release"),
    /expected source fingerprint was not found/,
  );
});
