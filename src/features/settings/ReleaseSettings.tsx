import { useRef, useState } from 'preact/hooks';
import type { UpdateState } from '../../shared/types/updater';
import { Button } from '../../shared/ui/Button';
import { checkForExtensionUpdates, parseGithubRepo } from '../updater/githubReleaseApi';
import { UpdateBanner } from '../updater/UpdateBanner';

interface ReleaseSettingsProps {
  repo: string;
  updateState: UpdateState;
  onSave: (repo: string) => Promise<void>;
}

async function requestCheck(): Promise<UpdateState> {
  try {
    const message = { action: 'checkUpdates' } as const;
    const response = await globalThis.chrome?.runtime?.sendMessage?.<typeof message, UpdateState | null>(message);
    if (response?.checkedAt != null) return response;
  } catch {
    // A missing service worker can be bypassed on the extension's own options page.
  }
  return checkForExtensionUpdates();
}

export function ReleaseSettings({ repo, updateState, onSave }: ReleaseSettingsProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const checked = updateState.checkedAt === null ? null : new Date(updateState.checkedAt);
  const version = globalThis.chrome?.runtime?.getManifest?.().version ?? updateState.currentVersion;

  async function save(check: boolean) {
    const value = (draft ?? repo).trim();
    const parsed = parseGithubRepo(value);
    setMessage('');
    setError('');
    if (value && !parsed) {
      setInvalid(true);
      input.current?.focus();
      return;
    }
    const normalized = parsed ? `${parsed.owner}/${parsed.name}` : '';
    setBusy(true);
    try {
      if (normalized !== repo) await onSave(normalized);
      setDraft(null);
      if (!check) {
        setMessage(normalized ? 'Репозиторий сохранён.' : 'Репозиторий удалён.');
        return;
      }
      setMessage('Проверяем обновления…');
      const result = await requestCheck();
      if (!result.latestVersion && normalized) {
        setError('Не удалось получить релиз. Проверьте репозиторий и подключение к сети.');
        setMessage('');
      } else {
        setMessage(result.hasUpdate ? 'Проверка завершена. Доступна новая версия.' :
          result.latestVersion ? 'Установлена актуальная версия.' : 'Проверка завершена. Укажите репозиторий для поиска релизов.');
      }
    } catch {
      setError('Не удалось сохранить настройки или проверить обновления. Повторите попытку.');
      setMessage('');
    } finally {
      setBusy(false);
    }
  }

  return <section class="settings-card release-card" aria-labelledby="updates-heading">
    <div class="stack-small">
      <h2 id="updates-heading">Обновления (GitHub Releases)</h2>
      <dl class="version-info">
        <div><dt>Текущая версия</dt><dd>{version}</dd></div>
        <div><dt>Последняя проверка</dt><dd>{checked
          ? <time dateTime={checked.toISOString()}>{checked.toLocaleString('ru-RU')}</time> : 'Ещё не выполнялась'}</dd></div>
      </dl>
    </div>
    <div class="stack-small">
      <form class="field" onSubmit={(event) => { event.preventDefault(); void save(false); }}>
        <label for="github-repo">Репозиторий GitHub</label>
        <div class="input-action">
          <input id="github-repo" ref={input} value={draft ?? repo} placeholder="owner/repo" autoComplete="off"
            spellcheck={false} readOnly={busy} aria-invalid={invalid ? 'true' : undefined}
            aria-describedby={invalid ? 'repo-error' : undefined} onInput={(event) => {
              setDraft(event.currentTarget.value); setInvalid(false); setError(''); setMessage('');
            }} />
          <Button type="submit" disabled={busy || (draft ?? repo) === repo}>Сохранить</Button>
        </div>
        {invalid && <p role="alert" class="error" id="repo-error">Введите репозиторий в формате owner/repo.</p>}
      </form>
      <div><Button busy={busy} onClick={() => void save(true)}>Проверить обновления</Button></div>
      <p class="action-status" role="status">{message}</p>
      {error && <p role="alert" class="error">{error}</p>}
    </div>
    <UpdateBanner updateState={updateState} />
  </section>;
}
