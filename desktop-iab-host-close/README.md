# Close a frozen in-app browser tab from the main process

## Why closing gets stuck

Codex Desktop `26.820.9563.0` asks the UI renderer to close an in-app browser
tab. The main process sends a close command, then waits for the renderer to
report that the webview was destroyed. When that renderer stops processing
messages, the tab's close button and the native close-tab shortcut stop working
with it.

The main process already holds the guest `webContents`. It can close the guest
without waiting for the renderer that is stuck.

[#33822](https://github.com/openai/codex/issues/33822) and
[#33016](https://github.com/openai/codex/issues/33016) track related freezes
caused by large output and long conversations. This patch does not change
rendering limits or virtualization. It changes only the close path.

## What this patch changes

- The main-process close-tab shortcut calls `closePage` directly.
- The main process finalizes a teardown whose reason is `closed`.
- The guest closes with
  `webContents.close({ waitForBeforeUnload: false })`.
- The renderer notification remains for UI cleanup, but closing no longer waits
  for its reply.

Suspension and restore still use the existing teardown path.

This provides a host-owned escape path. It does not move the visible close
button out of a frozen UI renderer.

The patch does not call `forcefullyCrashRenderer()`. Electron may place more
than one page in a renderer process, so force-crashing it can also terminate a
page that is still working.

## What the tests cover

The six tests cover a renderer notification that never acknowledges, an
unaffected neighboring guest, a repeated close request, an already-destroyed
guest, a changed release fingerprint, and an attempt to patch the same bundle
twice. They all pass.

The patcher also matched the shipped `26.820.9563.0` main bundle. The patched
bundle passed `node --check`.

Run the checks with:

```powershell
node --test desktop-iab-host-close/host-owned-close.test.mjs
node desktop-iab-host-close/patch-bundle.mjs <main-bundle.js> <patched-main-bundle.js>
node --check <patched-main-bundle.js>
```

The script writes a separate bundle and does not modify the installed AppX
package.

## Where this stands upstream

This private branch contains a release-specific patch and its tests. It is not
ready for an upstream PR because `openai/codex` does not publish the Electron
main-process source. If the maintainers provide that source location or another
supported contribution path, the lifecycle change can be moved there without
the bundle patcher.
