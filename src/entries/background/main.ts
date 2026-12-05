import { checkForExtensionUpdates } from '../../features/updater/githubReleaseApi';
import { runExtensionAction, type ExtensionAction } from '../../shared/extensionActions';
import type { UpdateState } from '../../shared/types/updater';

export const UPDATE_ALARM_NAME = 'printos-check-updates';
export const UPDATE_ALARM_PERIOD_MINUTES = 240;
const UPDATE_BADGE_COLOR = '#2563eb';

type BackgroundAction = ExtensionAction | 'checkUpdates';

interface BackgroundMessage {
  action?: BackgroundAction;
}

async function updateBadge(state: UpdateState): Promise<void> {
  try {
    await chrome.action.setBadgeText({ text: state.hasUpdate ? 'NEW' : '' });
    if (state.hasUpdate) {
      await chrome.action.setBadgeBackgroundColor({ color: UPDATE_BADGE_COLOR });
    }
  } catch {
    // Badge APIs are unavailable in some Chromium builds; updates still work.
  }
}

function requestNativeUpdateCheck(): void {
  try {
    void Promise.resolve(chrome.runtime.requestUpdateCheck?.()).catch(
      () => undefined,
    );
  } catch {
    // The update check API is missing outside Chromium policy distributions.
  }
}

export async function ensureUpdateAlarm(): Promise<void> {
  try {
    await chrome.alarms.create(UPDATE_ALARM_NAME, {
      periodInMinutes: UPDATE_ALARM_PERIOD_MINUTES,
    });
  } catch {
    // The alarm is best-effort: a missing API must not break the extension.
  }
}

export async function performUpdateCheck(): Promise<UpdateState> {
  try {
    const state = await checkForExtensionUpdates();
    await updateBadge(state);
    return state;
  } finally {
    requestNativeUpdateCheck();
  }
}

function runScheduledCheck(): void {
  void ensureUpdateAlarm();
  void performUpdateCheck();
}

chrome.runtime.onInstalled?.addListener(runScheduledCheck);
chrome.runtime.onStartup?.addListener(runScheduledCheck);

chrome.alarms?.onAlarm?.addListener((alarm) => {
  if (alarm.name !== UPDATE_ALARM_NAME) return;
  void performUpdateCheck();
});

chrome.runtime.onMessage.addListener(
  (message: BackgroundMessage | null, sender, respond) => {
    if (sender.id !== chrome.runtime.id) return;

    const action = message?.action;
    if (action === 'checkUpdates') {
      void performUpdateCheck().then(
        (state) => respond(state),
        () => respond(null),
      );
      return true;
    }

    if (action !== 'openOptionsPage' && action !== 'reload') return;
    void runExtensionAction(action).then(
      () => respond(true),
      () => respond(false),
    );
    return true;
  },
);
