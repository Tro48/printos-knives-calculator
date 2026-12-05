import { useState } from 'preact/hooks';
import { runExtensionAction } from '../../shared/extensionActions';
import type { UpdateState } from '../../shared/types/updater';
import { Button } from '../../shared/ui/Button';
import { sanitizeGithubHttpsUrl } from './githubReleaseApi';

interface UpdateBannerProps {
  updateState: UpdateState;
  onReload?: () => void;
}

export function UpdateBanner({ updateState, onReload }: UpdateBannerProps) {
  const [failed, setFailed] = useState(false);
  if (!updateState.hasUpdate) return null;
  const { latestVersion, releaseUrl } = updateState;
  const safeReleaseUrl = sanitizeGithubHttpsUrl(releaseUrl);
  async function reload() {
    setFailed(false);
    try {
      if (onReload) await onReload();
      else await runExtensionAction('reload');
    } catch {
      setFailed(true);
    }
  }
  return (
    <aside class="update-banner" aria-label="Обновление плагина">
      <strong role="status">Доступно обновление{latestVersion && ` v${latestVersion.replace(/^v/i, '')}`}</strong>
      <div class="actions">
        {safeReleaseUrl &&
          <a href={safeReleaseUrl} target="_blank" rel="noopener noreferrer">Открыть релиз</a>}
        <Button onClick={reload}>Перезагрузить плагин</Button>
      </div>
      {failed && <p role="alert" class="error">Не удалось перезагрузить плагин. Повторите попытку.</p>}
    </aside>
  );
}
