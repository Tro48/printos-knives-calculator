import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { getDefaultValue } from '../../shared/storage/storageClient';
import { useSyncedStorage } from '../../shared/storage/useSyncedStorage';
import type { KnifeRecord } from '../../shared/types/knife';
import { Button } from '../../shared/ui/Button';
import { searchKnives } from '../knives/searchKnives';
import { KnifeFormModal } from './KnifeFormModal';
import { downloadKnives, readKnifeFile } from './knifeCsvFile';

type Confirmation =
  | { action: 'import'; file: string; records: KnifeRecord[] }
  | { action: 'reset' }
  | { action: 'delete'; knife: KnifeRecord };

function filterKnives(knives: KnifeRecord[], input: string) {
  const query = input.trim().toLowerCase();
  if (!query) return knives;
  const numbers = /^\d+$/.test(query) ? searchKnives(knives, query).map(({ knife }) => knife.id) : [];
  const matches = new Set(numbers);
  return knives.filter((knife) => matches.has(knife.id) ||
    knife.name.toLowerCase().includes(query) || knife.streams.includes(query));
}

export function KnivesTableEditor() {
  const [knives, setKnives, loaded] = useSyncedStorage('knives');
  const [query, setQuery] = useState('');
  const [editor, setEditor] = useState<KnifeRecord | null | undefined>();
  const [pending, setPending] = useState<Confirmation | null>(null);
  const [reading, setReading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);
  const confirmation = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLElement | null>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const importButton = useRef<HTMLButtonElement>(null);
  const visible = filterKnives(knives, query);

  useLayoutEffect(() => {
    if (pending) confirmation.current?.focus();
  }, [pending]);

  function ask(next: Confirmation, opener: HTMLElement | null) {
    trigger.current = opener;
    setMessage('');
    setError('');
    setPending(next);
  }

  function dismiss() {
    setPending(null);
    (trigger.current?.isConnected ? trigger.current : addButton.current)?.focus();
  }

  async function save(record: KnifeRecord) {
    if (editor && !knives.some(({ id }) => id === record.id)) {
      throw new Error('Этот нож уже удалён. Закройте форму и добавьте его заново.');
    }
    await setKnives((prev) => editor
      ? prev.map((knife) => knife.id === record.id ? record : knife)
      : [...prev, record]);
    setError('');
    setMessage(`Нож «${record.name}» ${editor ? 'сохранён' : 'добавлен'}.`);
  }

  async function read(file?: File) {
    if (!file) return;
    setReading(true);
    setPending(null);
    setMessage('Читаем CSV…');
    setError('');
    try {
      const records = await readKnifeFile(file);
      ask({ action: 'import', file: file.name, records }, importButton.current);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Не удалось прочитать CSV. Выберите файл снова.');
      setMessage('');
    } finally {
      setReading(false);
    }
  }

  async function confirm() {
    if (!pending) return;
    const action = pending;
    dismiss();
    try {
      if (action.action === 'delete') {
        await setKnives((prev) => prev.filter((knife) => knife.id !== action.knife.id));
        setMessage(`Нож «${action.knife.name}» удалён.`);
        addButton.current?.focus();
      } else if (action.action === 'reset') {
        await setKnives(getDefaultValue('knives'));
        setQuery('');
        setMessage('Базовый справочник восстановлен.');
      } else {
        await setKnives(action.records);
        setQuery('');
        setMessage(`Импортировано ножей: ${action.records.length}.`);
      }
    } catch (reason) {
      setMessage('');
      setError(reason instanceof Error ? reason.message : 'Не удалось сохранить изменения справочника.');
    }
  }

  function exportFile() {
    setError('');
    try {
      downloadKnives(knives);
      setMessage(`Файл knives.csv подготовлен. Записей: ${knives.length}.`);
    } catch {
      setMessage('');
      setError('Не удалось скачать CSV. Повторите попытку.');
    }
  }

  if (!loaded) return <p role="status">Загружаем справочник ножей…</p>;
  return <section class="catalog" id="knives" aria-labelledby="catalog-heading">
    <div class="catalog-heading">
      <div><h2 id="catalog-heading">Справочник ножей</h2>
        <p class="muted" role="status">{query ? `Найдено: ${visible.length} из ${knives.length}` : `Всего ножей: ${knives.length}`}</p>
      </div>
      <Button buttonRef={addButton} variant="primary" onClick={() => { setPending(null); setEditor(null); }}>Добавить нож</Button>
    </div>
    <div class="catalog-tools">
      <div class="field"><label for="knife-filter">Поиск по справочнику</label>
        <input type="search" id="knife-filter" placeholder="Название, номер или ручьи" value={query}
          onInput={(event) => setQuery(event.currentTarget.value)} />
      </div>
      <div class="actions">
        <Button onClick={exportFile}>Экспорт CSV</Button>
        <Button buttonRef={importButton} busy={reading} onClick={() => fileInput.current?.click()}>Импорт CSV</Button>
        <input ref={fileInput} hidden type="file" accept=".csv,text/csv" aria-label="Импорт CSV"
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = '';
            void read(file);
          }} />
        <Button variant="ghost" onClick={(event) => ask({ action: 'reset' }, event.currentTarget)}>Сбросить к базе</Button>
      </div>
    </div>
    {pending && <div class="confirmation" ref={confirmation} tabIndex={-1} role="group" aria-labelledby="confirm-prompt">
      <p id="confirm-prompt">{pending.action === 'delete' ? `Удалить нож «${pending.knife.name}»?` :
        pending.action === 'reset' ? 'Заменить весь справочник базовыми ножами? Ваши изменения будут удалены.' :
          `Заменить весь справочник записями из файла «${pending.file}»? Сейчас записей: ${knives.length}. В файле: ${pending.records.length}.`}</p>
      <div class="actions"><Button onClick={dismiss}>Отмена</Button>
        <Button variant="danger" onClick={confirm}>{pending.action === 'delete' ? 'Подтвердить удаление' :
          pending.action === 'reset' ? 'Восстановить базу' : 'Заменить справочник'}</Button></div>
    </div>}
    <p role="status" class="action-status">{message}</p>
    {error && <p role="alert" class="error">{error}</p>}
    {visible.length ? <div class="table-scroll" role="region" aria-label="Таблица ножей с прокруткой" tabIndex={0}>
      <table aria-labelledby="catalog-heading">
        <thead><tr>{['НОЖ', 'Количество ручьев', 'Форма стикера', 'Размер', 'Кодов на листе', 'Действия'].map(
          (header) => <th scope="col" key={header}>{header}</th>)}</tr></thead>
        <tbody>{visible.map((knife) => <tr key={knife.id}>
          <th scope="row">{knife.name}</th><td>{knife.streams}</td><td>{knife.shape || '—'}</td>
          <td>{knife.size || '—'}</td><td>{knife.codesPerSheet || '—'}</td><td><div class="actions">
            <Button aria-label={`Редактировать ${knife.name}`} onClick={() => {
              setPending(null); setEditor(knife);
            }}>Редактировать</Button>
            <Button variant="ghost" aria-label={`Удалить ${knife.name}`}
              onClick={(event) => ask({ action: 'delete', knife }, event.currentTarget)}>Удалить</Button>
          </div></td>
        </tr>)}</tbody>
      </table>
    </div> : <p class="catalog-empty">{knives.length ? 'Ничего не найдено. Измените запрос.' :
      'Справочник пуст. Добавьте нож или импортируйте CSV.'}</p>}
    {editor !== undefined && <KnifeFormModal knife={editor} onSave={save} onClose={() => setEditor(undefined)} />}
  </section>;
}
