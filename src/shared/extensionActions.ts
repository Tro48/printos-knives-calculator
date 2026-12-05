export type ExtensionAction = 'openOptionsPage' | 'reload';

export async function runExtensionAction(action: ExtensionAction): Promise<void> {
  if (typeof chrome.runtime[action] === 'function') {
    await chrome.runtime[action]();
    return;
  }
  // Content scripts have access to runtime messaging, but not these two APIs.
  const done: unknown = await chrome.runtime.sendMessage({ action });
  if (done !== true) throw new Error('Команда расширения недоступна.');
}
