import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import type { StorageKey, StorageSchema } from './storageClient';
import {
  getDefaultValue,
  getStorage,
  setStorage,
  subscribeToStorage,
} from './storageClient';

export type StorageUpdater<T> = (value: T | ((previous: T) => T)) => Promise<void>;

function resolveDefault<T>(key: StorageKey, defaultValue: T | undefined): T {
  return defaultValue !== undefined
    ? defaultValue
    : (getDefaultValue(key) as unknown as T);
}

type SyncedValue<T> = [value: T, update: StorageUpdater<T>, loaded: boolean];

export function useSyncedStorage<K extends StorageKey>(
  key: K,
): SyncedValue<StorageSchema[K]>;
export function useSyncedStorage<T>(key: StorageKey): SyncedValue<T>;
export function useSyncedStorage<T>(
  key: StorageKey,
  defaultValue: T,
): SyncedValue<T>;
export function useSyncedStorage<T = unknown>(
  key: StorageKey,
  defaultValue?: T,
): SyncedValue<T> {
  const defaultRef = useRef<T | undefined>(defaultValue);
  defaultRef.current = defaultValue;

  const [value, setValue] = useState<T>(() => resolveDefault(key, defaultValue));
  const [loaded, setLoaded] = useState(false);
  const valueRef = useRef(value);
  const revision = useRef(0);

  useEffect(() => {
    let active = true;
    setLoaded(false);
    const initialRevision = revision.current;
    valueRef.current = resolveDefault(key, defaultRef.current);
    setValue(valueRef.current);

    void getStorage(key)
      .then((stored) => {
        if (active) setLoaded(true);
        if (active && revision.current === initialRevision) {
          const next = stored as unknown as T;
          valueRef.current = next;
          setValue(next);
        }
      })
      .catch(() => undefined);

    const unsubscribe = subscribeToStorage(key, (next) => {
      if (active) {
        setLoaded(true);
        revision.current++;
        const resolved = next as unknown as T;
        valueRef.current = resolved;
        setValue(resolved);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [key]);

  const update = useCallback<StorageUpdater<T>>(
    (next) => {
      revision.current++;
      const resolved =
        typeof next === 'function'
          ? (next as (previous: T) => T)(valueRef.current)
          : next;
      valueRef.current = resolved;
      setValue(resolved);
      return setStorage(
        key,
        resolved as unknown as StorageSchema[typeof key],
      );
    },
    [key],
  );

  return [value, update, loaded];
}
