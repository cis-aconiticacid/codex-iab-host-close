# Codex IAB host-owned close

Private work-in-progress for Codex Desktop `26.820.9563.0`.

The packaged Desktop main process owns each Browser sidebar guest `webContents`,
but the current close path delegates both the close command and teardown
completion to the UI renderer. If that renderer is frozen, neither the visible
close control nor the native close-tab accelerator can complete the teardown.

This patch keeps the normal renderer notification for reconciliation while
moving close completion into the main process:

1. The main-process close-tab accelerator calls `closePage` directly.
2. A `closed` teardown is finalized synchronously by the main process.
3. Guest `webContents.close({ waitForBeforeUnload: false })` is explicit.
4. Suspension and restore behavior are unchanged.

`forcefullyCrashRenderer()` is deliberately excluded. Electron warns that
multiple `webContents` can share one renderer process, so force-crashing it can
take unrelated tabs with it.

## Validation

Run:

```powershell
node --test desktop-iab-host-close/host-owned-close.test.mjs
node desktop-iab-host-close/patch-bundle.mjs <main-bundle.js> <patched-main-bundle.js>
node --check <patched-main-bundle.js>
```

The patcher is release-fingerprinted and refuses to modify an unknown or
already-patched bundle. It does not modify the installed AppX package.

The public `openai/codex` repository does not contain the Desktop Electron main
process source. This directory is therefore a tested private patch artifact,
not yet an upstream-ready pull request. The source-level change must be applied
in OpenAI's Desktop repository once maintainers provide that contribution
surface.
