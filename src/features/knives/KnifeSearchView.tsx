import { useEffect, useId, useMemo, useRef, useState } from 'preact/hooks';
import { useSyncedStorage } from '../../shared/storage/useSyncedStorage';
import type { KnifeRecord } from '../../shared/types/knife';
import { Button } from '../../shared/ui/Button';
import { KnifeDetailsCard } from './KnifeDetailsCard';
import { pushRecentKnife, resolveRecentKnives } from './recentKnives';
import { sanitizeDigitQuery, searchKnives } from './searchKnives';

export function KnifeSearchView() {
  const [knives] = useSyncedStorage<KnifeRecord[] | null>('knives', null);
  const [recent, setRecent] = useSyncedStorage<string[] | null>('recentKnifeIds', null);
  const [query, setQuery] = useState('');
  const [pickedId, setPickedId] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const matches = useMemo(() => searchKnives(knives ?? [], query), [knives, query]);
  const exact = matches.filter((match) => match.matchType === 'exact');
  const selected = knives?.find((knife) => knife.id === pickedId) ??
    (exact.length === 1 ? exact[0]?.knife : undefined);
  const selectedId = selected?.id;
  const historyReady = recent !== null;
  const history = resolveRecentKnives(recent ?? [], knives ?? []).slice(0, 5);
  const showMatches = matches.length > 1 || (matches.length === 1 && exact.length === 0);

  const quietStatus = selected || (knives?.length && (!query || matches.length === 1));

  useEffect(() => {
    if (historyReady && selectedId) void setRecent((previous) => pushRecentKnife(previous ?? [], selectedId));
  }, [historyReady, query, selectedId, setRecent]);

  function changeQuery(value: string) {
    setQuery(value);
    setPickedId(null);
  }

  function openRecent(knife: KnifeRecord) {
    setQuery(knife.name.match(/\d+/)?.[0] ?? '');
    setPickedId(knife.id);
  }

  return (
    <div class="knives-layout">
      <div class="knives-controls">
        <div class="field">
          <label for={id} class="sr-only">Номер ножа</label>
          <div class="search-row">
            <input ref={input} id={id} type="search" inputMode="numeric" autoComplete="off"
              spellcheck={false} value={query} placeholder="Номер ножа (например, 0055)" onInput={(event) => {
                const field = event.currentTarget;
                const digits = sanitizeDigitQuery(field.value);
                if (field.value !== digits) field.value = digits;
                if (digits !== query) changeQuery(digits);
              }} />
            <Button variant="ghost" disabled={!query && !selected} onClick={() => {
              changeQuery('');
              input.current?.focus();
            }}>Очистить</Button>
          </div>
        </div>
        {history.length > 0 && (
          <section class="stack-small" aria-label="Недавние ножи">
            <div class="chips">{history.map((knife) => (
              <Button key={knife.id} class="chip" onClick={() => openRecent(knife)}>{knife.name}</Button>
            ))}</div>
          </section>
        )}
      </div>
      <div class="knives-output">
        <p role="status" aria-atomic="true" class={quietStatus ? 'sr-only' : 'search-status'}>
          {selected ? `Открыта карточка ножа ${selected.name}.` :
            !knives ? 'Загружаем справочник…' : !knives.length ? 'Справочник пуст. Добавьте ножи в настройках.' :
            !query ? 'Введите цифры из номера или маркировки ножа.' :
            matches.length ? `Найдено ножей: ${matches.length}. Выберите нож.` :
            'Ничего не найдено. Проверьте номер ножа.'}
        </p>
        {selected && <KnifeDetailsCard knife={selected} />}
        {showMatches && (
          <ul class="match-list" aria-label="Результаты поиска">
            {matches.map(({ knife }) => (
              <li key={knife.id}>
                <button type="button" aria-pressed={selectedId === knife.id} onClick={() => setPickedId(knife.id)}>
                  {knife.name}<span aria-hidden="true">{selectedId === knife.id ? '✓' : '›'}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
