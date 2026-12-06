import { newId } from "./model";
import {
  cachedRecoveryEncoding,
  hydrateRecoveryMedia,
  isRecoveryMediaDigest,
  packRecoveryMedia,
} from "./recovery-media";
import type { PackedRecoveryMedia } from "./recovery-media";

export const WORKSPACE_RECOVERY_DATABASE = "scislide-workspace";
export const WORKSPACE_STORE = "recovery";
export const HISTORY_STORE = "history";
const MEDIA_STORE = "media";
const OWNERS_STORE = "media-owners";
const ENVELOPE = "scislide-recovery-media-v1";
type SnapshotStore = typeof WORKSPACE_STORE | typeof HISTORY_STORE;
const arrayBufferByteLength = Object.getOwnPropertyDescriptor(
  ArrayBuffer.prototype,
  "byteLength",
)!.get!;

function isArrayBuffer(value: unknown): value is ArrayBuffer {
  if (!value || typeof value !== "object") return false;
  try {
    arrayBufferByteLength.call(value);
    return true;
  } catch {
    return false;
  }
}

interface Envelope {
  format: typeof ENVELOPE;
  revision: string;
  digests: string[];
  value: unknown;
}

export interface IndexedRecovery {
  value: unknown;
  raw: unknown;
  exists: boolean;
  revision: string | undefined;
  digests: Set<string>;
}

interface Owners {
  snapshots: string[];
  retain?: true;
}

const unavailableErrors = [
  "SecurityError",
  "InvalidStateError",
  "NotSupportedError",
  "UnknownError",
];

function openDatabase(
  name: string,
  version: number,
  stores: string[],
  options: { availableFallback?: boolean; existingOnly?: boolean },
): Promise<IDBDatabase | null> {
  if (!globalThis.indexedDB) return Promise.resolve(null);
  return new Promise((resolve, reject) => {
    let request: IDBOpenDBRequest;
    let blocked = false;
    let absent = false;
    try {
      request = indexedDB.open(name, version);
    } catch (error) {
      if (
        options.availableFallback &&
        !(error instanceof DOMException && error.name === "QuotaExceededError")
      )
        resolve(null);
      else reject(error);
      return;
    }
    request.onupgradeneeded = (event) => {
      if (options.existingOnly && event.oldVersion === 0) {
        absent = true;
        request.transaction?.abort();
        return;
      }
      for (const store of stores)
        if (!request.result.objectStoreNames.contains(store))
          request.result.createObjectStore(store);
    };
    request.onsuccess = () => {
      const database = request.result;
      database.onversionchange = () => database.close();
      if (blocked) database.close();
      else resolve(database);
    };
    request.onerror = () => {
      if (
        absent ||
        (options.availableFallback &&
          unavailableErrors.includes(request.error?.name ?? ""))
      )
        resolve(null);
      else reject(request.error ?? new Error("Recovery could not be opened."));
    };
    request.onblocked = () => {
      blocked = true;
      reject(
        new Error("Recovery storage is blocked by another SciSlide window."),
      );
    };
  });
}

export function openRecoveryDatabase(availableFallback = false) {
  return openDatabase(
    WORKSPACE_RECOVERY_DATABASE,
    2,
    [WORKSPACE_STORE, HISTORY_STORE, MEDIA_STORE, OWNERS_STORE],
    { availableFallback },
  );
}

export async function readLegacyIndexedHistory(name: string, key: string) {
  const database = await openDatabase(name, 1, [], { existingOnly: true });
  if (!database) return undefined;
  try {
    return await new Promise<unknown>((resolve, reject) => {
      const transaction = database.transaction(HISTORY_STORE, "readonly");
      const request = transaction.objectStore(HISTORY_STORE).get(key);
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () =>
        reject(
          transaction.error ?? new Error("Recovery history could not be read."),
        );
    });
  } finally {
    database.close();
  }
}

function sameLegacyValue(left: unknown, right: unknown): boolean {
  if (left === right) return true;
  if (!left || !right) return false;
  const kind = Object.prototype.toString.call(left);
  if (kind !== Object.prototype.toString.call(right)) return false;
  if (Array.isArray(left) && Array.isArray(right)) {
    if (left.length !== right.length) return false;
  } else if (kind !== "[object Object]") return false;
  const a = left as Record<string, unknown>;
  const b = right as Record<string, unknown>;
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every(
      (key) => Object.hasOwn(b, key) && sameLegacyValue(a[key], b[key]),
    )
  );
}

/** Remove only the original source after the independent v2 write has committed. */
export async function retireLegacyIndexedHistory(
  name: string,
  key: string,
  migrated: unknown,
) {
  const database = await openDatabase(name, 1, [], { existingOnly: true });
  if (!database) return;
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(HISTORY_STORE, "readwrite");
      const store = transaction.objectStore(HISTORY_STORE);
      const request = store.get(key);
      request.onsuccess = () => {
        try {
          if (sameLegacyValue(migrated, request.result)) store.delete(key);
        } catch {
          transaction.abort();
        }
      };
      transaction.oncomplete = () => resolve();
      transaction.onabort = () =>
        reject(
          transaction.error ?? new Error("Legacy recovery was preserved."),
        );
    });
  } finally {
    database.close();
  }
}

function unpackEnvelope(raw: unknown): IndexedRecovery {
  const envelope = raw as Partial<Envelope> | undefined;
  if (envelope?.format === ENVELOPE && typeof envelope.revision === "string") {
    return {
      value: envelope.value,
      raw: envelope.value,
      exists: true,
      revision: envelope.revision,
      digests: new Set(
        Array.isArray(envelope.digests)
          ? envelope.digests.filter(isRecoveryMediaDigest)
          : [],
      ),
    };
  }
  return {
    value: raw,
    raw,
    exists: raw !== undefined,
    revision: undefined,
    digests: new Set(),
  };
}

export function readIndexedRecovery(
  database: IDBDatabase,
  store: SnapshotStore,
  key: string,
  hydrate = true,
): Promise<IndexedRecovery> {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(
      hydrate ? [store, MEDIA_STORE] : [store],
      "readonly",
    );
    const request = transaction.objectStore(store).get(key);
    let snapshot: IndexedRecovery;
    const bodies = new Map<string, ArrayBuffer>();
    const encodings = new Map<string, string>();
    request.onsuccess = () => {
      snapshot = unpackEnvelope(request.result);
      if (!hydrate || !snapshot.digests.size) return;
      const media = transaction.objectStore(MEDIA_STORE);
      for (const digest of snapshot.digests) {
        const encoding = cachedRecoveryEncoding(digest);
        if (encoding !== undefined) {
          // Check that the body still exists without copying large binary values
          // that this window has already hashed and has in memory.
          const existing = media.getKey(digest);
          existing.onsuccess = () => {
            if (existing.result !== undefined) encodings.set(digest, encoding);
          };
          continue;
        }
        const body = media.get(digest);
        body.onsuccess = () => {
          if (isArrayBuffer(body.result)) bodies.set(digest, body.result);
        };
      }
    };
    transaction.oncomplete = () => {
      try {
        if (bodies.size || encodings.size)
          snapshot.value = hydrateRecoveryMedia(
            snapshot.raw,
            store === HISTORY_STORE,
            bodies,
            encodings,
          );
        resolve(snapshot);
      } catch (error) {
        reject(error);
      }
    };
    transaction.onabort = () =>
      reject(transaction.error ?? new Error("Recovery could not be read."));
  });
}

function commit(
  database: IDBDatabase,
  store: SnapshotStore,
  key: string,
  before: IndexedRecovery,
  after: PackedRecoveryMedia | undefined,
): Promise<boolean> {
  const owner = `${store}/${key}`;
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(
      [store, MEDIA_STORE, OWNERS_STORE],
      "readwrite",
    );
    const snapshots = transaction.objectStore(store);
    const media = transaction.objectStore(MEDIA_STORE);
    const ownership = transaction.objectStore(OWNERS_STORE);
    let changed = false;
    let failure: unknown;
    const update = (action: () => void) => {
      try {
        action();
      } catch (error) {
        failure = error;
        transaction.abort();
      }
    };

    const current = snapshots.get(key);
    current.onsuccess = () =>
      update(() => {
        const latest = unpackEnvelope(current.result);
        if (
          latest.revision !== before.revision ||
          latest.exists !== before.exists
        )
          return;

        if (after) {
          const envelope: Envelope = {
            format: ENVELOPE,
            revision: newId(),
            digests: [...after.digests],
            value: after.value,
          };
          snapshots.put(envelope, key);
        } else {
          snapshots.delete(key);
        }
        changed = true;

        for (const digest of before.digests) {
          if (after?.digests.has(digest)) continue;
          const request = ownership.get(digest);
          request.onsuccess = () =>
            update(() => {
              const row = request.result as Owners | undefined;
              if (
                !Array.isArray(row?.snapshots) ||
                !row.snapshots.includes(owner)
              )
                return;
              const remaining = row.snapshots.filter(
                (snapshot) => snapshot !== owner,
              );
              if (remaining.length || row.retain) {
                ownership.put({ ...row, snapshots: remaining }, digest);
              } else {
                ownership.delete(digest);
                media.delete(digest);
              }
            });
        }
        for (const digest of after?.digests ?? []) {
          const body = after?.bodies.get(digest);
          if (before.digests.has(digest)) {
            if (body) {
              const existing = media.getKey(digest);
              existing.onsuccess = () =>
                update(() => {
                  if (existing.result === undefined) media.put(body, digest);
                });
            }
            continue;
          }
          const request = ownership.get(digest);
          request.onsuccess = () =>
            update(() => {
              const raw = request.result as Owners | undefined;
              const snapshots = Array.isArray(raw?.snapshots)
                ? raw.snapshots
                : [];
              if (!body)
                throw new Error("Recovery media to be stored is unavailable.");
              const existing = media.getKey(digest);
              existing.onsuccess = () =>
                update(() => {
                  const retain =
                    raw?.retain ||
                    (existing.result !== undefined &&
                      !Array.isArray(raw?.snapshots));
                  if (existing.result === undefined) media.put(body, digest);
                  ownership.put(
                    {
                      snapshots: [...new Set([...snapshots, owner])],
                      ...(retain && { retain: true }),
                    } satisfies Owners,
                    digest,
                  );
                });
            });
        }
      });
    transaction.oncomplete = () => resolve(changed);
    transaction.onabort = () =>
      reject(
        failure ??
          transaction.error ??
          new Error("Recovery could not be saved."),
      );
  });
}

export const DELETE_INDEXED_RECOVERY = Symbol("delete recovery");
export const KEEP_INDEXED_RECOVERY = Symbol("keep recovery");

export interface RecoveryChange {
  value: unknown;
  /** Valid history records precede opaque legacy records. */
  validatedRecords?: number;
}

/** Prepare data outside transactions, then compare and update all stores at once. */
export async function mutateIndexedRecovery(
  database: IDBDatabase,
  store: SnapshotStore,
  key: string,
  update: (
    current: IndexedRecovery,
  ) =>
    | RecoveryChange
    | typeof DELETE_INDEXED_RECOVERY
    | typeof KEEP_INDEXED_RECOVERY
    | Promise<
        | RecoveryChange
        | typeof DELETE_INDEXED_RECOVERY
        | typeof KEEP_INDEXED_RECOVERY
      >,
  hydrate = true,
): Promise<void> {
  for (let attempt = 0; attempt < 20; attempt++) {
    const current = await readIndexedRecovery(database, store, key, hydrate);
    const next = await update(current);
    if (next === KEEP_INDEXED_RECOVERY) return;
    const packed =
      next === DELETE_INDEXED_RECOVERY
        ? undefined
        : await packRecoveryMedia(
            next.value,
            store === HISTORY_STORE,
            current.digests,
            next.validatedRecords,
          );
    if (await commit(database, store, key, current, packed)) return;
  }
  throw new Error(
    "Recovery changed repeatedly in another SciSlide window. Try again.",
  );
}
