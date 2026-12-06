import { WORKSPACE_RECOVERY_DATABASE } from "../src/lib/recovery-indexed";
import { RECOVERY_HISTORY_DATABASE } from "../src/lib/recovery-history";

type Store = Map<string, unknown>;
type Stores = Map<string, Store>;
type Request = {
  result?: unknown;
  onsuccess?: () => void;
};

/** FIFO transactions with commit/abort across all stores. */
export function testRecoveryIndexedDB(history = false) {
  const primaryStore = history ? "history" : "recovery";
  const primaryKey = history ? "documents" : "workspace";
  const databases = new Map<string, { version: number; stores: Stores }>();
  const canonical: Stores = new Map(
    ["recovery", "history", "media", "media-owners"].map((name) => [
      name,
      new Map(),
    ]),
  );
  databases.set(WORKSPACE_RECOVERY_DATABASE, { version: 2, stores: canonical });
  const legacyHistory = new Map<string, unknown>();
  const state = {
    get value(): unknown {
      const raw = canonical.get(primaryStore)!.get(primaryKey) as
        { format?: string; value?: unknown } | undefined;
      return raw?.format === "scislide-recovery-media-v1" ? raw.value : raw;
    },
    set value(value: unknown) {
      canonical.get(primaryStore)!.set(primaryKey, value);
    },
    get legacyHistory(): unknown {
      return legacyHistory.get("documents");
    },
    set legacyHistory(value: unknown) {
      legacyHistory.set("documents", value);
      databases.set(RECOVERY_HISTORY_DATABASE, {
        version: 1,
        stores: new Map([["history", legacyHistory]]),
      });
    },
    failNextWrite: false,
    failWrites: false,
    failNextRead: false,
    holdNextWrite: false,
    release: undefined as (() => void) | undefined,
    writes: 0,
    commits: 0,
    databases: [] as string[],
    compoundWrites: 0,
  };
  const transactions: (() => void)[] = [];
  let active = false;
  const advance = () => {
    active = transactions.length > 0;
    if (active) queueMicrotask(transactions.shift()!);
  };
  function transaction(available: Stores, mode: string) {
    const pending = new Map<
      Store,
      Map<string, { value: unknown } | undefined>
    >();
    const jobs: (() => void)[] = [];
    let finished = false;
    let primaryWrite = false;
    let primaryRead = false;
    const instance = {
      error: null as DOMException | null,
      oncomplete: undefined as (() => void) | undefined,
      onabort: undefined as (() => void) | undefined,
      abort() {
        finished = true;
        queueMicrotask(() => {
          instance.onabort?.();
          advance();
        });
      },
      objectStore(name: string) {
        const store = available.get(name);
        if (!store) throw new Error(`Unknown mock object store: ${name}`);
        const primary = available === canonical && name === primaryStore;
        const staged = pending.get(store) ?? new Map();
        pending.set(store, staged);
        const read = (key: string, keyOnly = false) => {
          primaryRead ||= primary;
          const request: Request = {};
          jobs.push(() => {
            const exists = staged.has(key) ? !!staged.get(key) : store.has(key);
            const value = staged.has(key)
              ? staged.get(key)?.value
              : store.get(key);
            request.result = keyOnly
              ? exists
                ? key
                : undefined
              : structuredClone(value);
            request.onsuccess?.();
          });
          return request;
        };
        return {
          get: read,
          getKey: (key: string) => read(key, true),
          put(value: unknown, key: string) {
            if (primary) {
              state.writes++;
              primaryWrite = true;
            }
            staged.set(key, { value: structuredClone(value) });
          },
          delete: (key: string) => staged.set(key, undefined),
        };
      },
    };
    transactions.push(() => {
      while (jobs.length && !finished) jobs.shift()!();
      const finish = () => {
        if (finished) return;
        finished = true;
        if (
          (mode === "readwrite" && (state.failNextWrite || state.failWrites)) ||
          (mode === "readonly" && state.failNextRead)
        ) {
          state.failNextWrite = false;
          state.failNextRead = false;
          instance.error = new DOMException(
            mode === "readonly" ? "Read unavailable" : "Quota exceeded",
            mode === "readonly" ? "UnknownError" : "QuotaExceededError",
          );
          instance.onabort?.();
        } else {
          for (const [store, entries] of pending)
            for (const [key, entry] of entries)
              if (entry) store.set(key, entry.value);
              else store.delete(key);
          if (primaryWrite) {
            state.commits++;
            if (primaryRead) state.compoundWrites++;
          }
          instance.oncomplete?.();
        }
        advance();
      };
      if (mode === "readwrite" && state.holdNextWrite) {
        state.holdNextWrite = false;
        state.release = finish;
      } else queueMicrotask(finish);
    });
    if (!active) advance();
    return instance;
  }
  const factory = {
    open(name: string, version: number) {
      state.databases.push(name);
      const previous = databases.get(name);
      const stores = previous?.stores ?? new Map<string, Store>();
      let aborted = false;
      const request = {
        error: null as DOMException | null,
        transaction: {
          abort: () => {
            aborted = true;
          },
        },
        result: {
          objectStoreNames: { contains: (store: string) => stores.has(store) },
          createObjectStore: (store: string) => stores.set(store, new Map()),
          close() {},
          transaction: (_stores: string[], mode: string) =>
            transaction(stores, mode),
        },
        onsuccess: undefined as (() => void) | undefined,
        onerror: undefined as (() => void) | undefined,
        onupgradeneeded: undefined as
          ((event: { oldVersion: number }) => void) | undefined,
      };
      queueMicrotask(() => {
        if (!previous || previous.version < version)
          request.onupgradeneeded?.({ oldVersion: previous?.version ?? 0 });
        if (aborted) {
          request.error = new DOMException("Upgrade aborted", "AbortError");
          request.onerror?.();
        } else {
          databases.set(name, { version, stores });
          request.onsuccess?.();
        }
      });
      return request;
    },
  };
  return { state, factory: factory as unknown as IDBFactory, canonical };
}
