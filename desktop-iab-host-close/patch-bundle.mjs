import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const CLOSE_FOCUSED_TAB_BEFORE =
  "return r==null?!1:(this.windowManager.sendMessageToWebContents(n.windowState.owner,r),!0)";
const CLOSE_FOCUSED_TAB_AFTER =
  "return r==null?!1:(this.closePage(n.windowState.owner,n.conversationId,n.threadState.browserTabId,n.threadState.browserStorageId),!0)";

const TEARDOWN_DISPATCH_BEFORE =
  "this.options.windowManager.sendMessageToWebContents(e.owner,{type:`browser-sidebar-destroy-webview`,browserTabId:n.browserTabId,conversationId:t,mountGeneration:n.mountGeneration,reason:r,teardownId:a})}finalizeThreadTeardown";
const TEARDOWN_DISPATCH_AFTER =
  "r===`closed`&&this.finalizeThreadTeardown(e,t,n,a),this.options.windowManager.sendMessageToWebContents(e.owner,{type:`browser-sidebar-destroy-webview`,browserTabId:n.browserTabId,conversationId:t,mountGeneration:n.mountGeneration,reason:r,teardownId:a})}finalizeThreadTeardown";

const CLOSE_GUEST_BEFORE =
  "t!=null&&!t.isDestroyed()&&t.close()}removeClosedThreadState";
const CLOSE_GUEST_AFTER =
  "t!=null&&!t.isDestroyed()&&t.close({waitForBeforeUnload:!1})}removeClosedThreadState";

const REPLACEMENTS = [
  [
    "host-owned close-tab dispatch",
    CLOSE_FOCUSED_TAB_BEFORE,
    CLOSE_FOCUSED_TAB_AFTER,
  ],
  [
    "host-owned closed teardown",
    TEARDOWN_DISPATCH_BEFORE,
    TEARDOWN_DISPATCH_AFTER,
  ],
  [
    "explicit no-beforeunload guest close",
    CLOSE_GUEST_BEFORE,
    CLOSE_GUEST_AFTER,
  ],
];

function replaceExactlyOnce(source, label, before, after) {
  const first = source.indexOf(before);
  if (first === -1) {
    throw new Error(`${label}: expected source fingerprint was not found`);
  }
  if (source.indexOf(before, first + before.length) !== -1) {
    throw new Error(`${label}: source fingerprint is ambiguous`);
  }
  return source.slice(0, first) + after + source.slice(first + before.length);
}

export function patchDesktopMainBundle(source) {
  let patched = source;
  for (const [label, before, after] of REPLACEMENTS) {
    if (patched.includes(after)) {
      throw new Error(`${label}: bundle already contains the patch`);
    }
    patched = replaceExactlyOnce(patched, label, before, after);
  }
  return patched;
}

async function main() {
  const [inputPath, outputPath] = process.argv.slice(2);
  if (inputPath == null || outputPath == null) {
    throw new Error(
      "usage: node patch-bundle.mjs <input-main.js> <output-main.js>",
    );
  }

  const source = await readFile(inputPath, "utf8");
  const patched = patchDesktopMainBundle(source);
  await writeFile(outputPath, patched, "utf8");
}

if (
  process.argv[1] != null &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  await main();
}
