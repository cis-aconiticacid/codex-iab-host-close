export function closeGuestFromHost({
  finalizeClosedTeardown,
  notifyRenderer,
  teardownId,
  webContents,
}) {
  const finalized = finalizeClosedTeardown(teardownId);
  if (!finalized) return false;

  if (webContents != null && !webContents.isDestroyed()) {
    webContents.close({ waitForBeforeUnload: false });
  }

  try {
    notifyRenderer();
  } catch {
    // Renderer notification is reconciliation only. It cannot own close completion.
  }
  return true;
}
