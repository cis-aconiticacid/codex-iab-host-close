# Keep a frozen browser tab closable

A broken page should not take the Codex window hostage. In Desktop
`26.820.9563.0`, closing an in-app browser tab still depends on the UI renderer:
the main process sends the close command to that renderer, then waits for it to
report that the webview was destroyed. If the renderer is frozen, the close
button and the native close-tab shortcut both get stuck behind it.

Reports such as [#33822](https://github.com/openai/codex/issues/33822) and
[#33016](https://github.com/openai/codex/issues/33016) cover the broader freeze
problem. This patch does not try to fix large-output rendering or
virtualization. It only makes sure a frozen tab still has an escape route.

The main process already owns the guest `webContents`, so the fix is small. The
close-tab shortcut now calls `closePage` in the main process. A `closed`
teardown is finalized there immediately, and the guest is closed with
`webContents.close({ waitForBeforeUnload: false })`. The renderer still gets a
message so it can update its UI, but that message is no longer required to
finish the close. Suspension and restore keep their existing behavior.

I did not use `forcefullyCrashRenderer()`. Electron may place several pages in
one renderer process, so killing that process can also kill an unrelated tab.

## What is tested

All five focused tests pass. They cover a frozen renderer, duplicate teardown,
an already-destroyed guest, fingerprint drift, and double patching. The patch
also applies cleanly to the shipped `26.820.9563.0` main bundle, and the patched
JavaScript passes `node --check`.

To run the checks:

```powershell
node --test desktop-iab-host-close/host-owned-close.test.mjs
node desktop-iab-host-close/patch-bundle.mjs <main-bundle.js> <patched-main-bundle.js>
node --check <patched-main-bundle.js>
```

The script writes a new bundle. It does not touch the installed AppX package.

## Current boundary

This is a private patch prototype, not an upstream-ready PR. The public
`openai/codex` repository does not include the Electron main-process source. To
submit the fix, the same small change needs to be applied in OpenAI's Desktop
source tree after the maintainers provide the right contribution path.
