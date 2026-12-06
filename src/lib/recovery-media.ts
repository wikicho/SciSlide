type DataObject = Record<string, unknown>;
const REFERENCE = "scislide-media:sha256:";
const DIGEST_PATTERN = /^[0-9a-f]{64}$/;
const MAX_CACHE_BYTES = 128 * 1024 * 1024;
const MAX_CACHE_ENTRIES = 128;
const cache = new Map<
  string,
  {
    bytes: number;
    media: Promise<{ digest: string; body: ArrayBuffer }>;
    digest?: string;
  }
>();
const encodedSources = new Map<string, string>();
let cachedBytes = 0;

function object(value: unknown): DataObject | undefined {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as DataObject)
    : undefined;
}

function mediaAssets(value: unknown, history: boolean, validRecords?: number) {
  const snapshot = object(value);
  if (!snapshot) return [];
  const recoveries = history
    ? Array.isArray(snapshot.records)
      ? snapshot.records.map((record: unknown) => object(record)?.recovery)
      : []
    : [snapshot];
  return recoveries.flatMap((recovery, index) => {
    const assets = object(object(recovery)?.deck)?.assets;
    return Array.isArray(assets)
      ? assets
          .map(object)
          .filter((asset) => asset !== undefined)
          .map((asset) => ({
            asset,
            validated: index < (validRecords ?? Infinity),
          }))
      : [];
  });
}

function copyRecoveryAssets(value: unknown): unknown {
  const recovery = object(value);
  const deck = object(recovery?.deck);
  if (!Array.isArray(deck?.assets)) return value;
  return {
    ...recovery,
    deck: {
      ...deck,
      assets: deck.assets.map((value: unknown) => {
        const asset = object(value);
        return asset ? { ...asset } : value;
      }),
    },
  };
}

function copyAssetPaths(
  value: unknown,
  history: boolean,
  validRecords = Infinity,
) {
  if (!history) return copyRecoveryAssets(value);
  const snapshot = object(value);
  if (!Array.isArray(snapshot?.records)) return value;
  return {
    ...snapshot,
    records: snapshot.records.map((value: unknown, index: number) => {
      const record = object(value);
      if (!record || index >= validRecords) return value;
      const recovery = copyRecoveryAssets(record.recovery);
      return recovery === record.recovery ? value : { ...record, recovery };
    }),
  };
}

export function isRecoveryMediaDigest(value: unknown): value is string {
  return typeof value === "string" && DIGEST_PATTERN.test(value);
}

function reference(value: unknown): string | undefined {
  if (typeof value !== "string" || !value.startsWith(REFERENCE)) return;
  const digest = value.slice(REFERENCE.length);
  if (isRecoveryMediaDigest(digest)) return digest;
}

function mediaBytes(dataUrl: string): Uint8Array<ArrayBuffer> {
  const split = dataUrl.indexOf(",");
  const encoded = dataUrl.slice(split + 1);
  if (!dataUrl.slice(0, split).split(";").includes("base64"))
    return new TextEncoder().encode(decodeURIComponent(encoded));
  if ("fromBase64" in Uint8Array && typeof Uint8Array.fromBase64 === "function")
    return Uint8Array.fromBase64(encoded);
  const binary = atob(encoded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < bytes.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function base64(body: ArrayBuffer): string {
  const bytes = new Uint8Array(body);
  if ("toBase64" in bytes && typeof bytes.toBase64 === "function")
    return bytes.toBase64();
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000)
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

function contentAddress(dataUrl: string, subtle: SubtleCrypto) {
  const existing = cache.get(dataUrl);
  if (existing) {
    cache.delete(dataUrl);
    cache.set(dataUrl, existing);
    return existing.media;
  }
  const body = mediaBytes(dataUrl).buffer;
  const media = subtle.digest("SHA-256", body).then((digest) => ({
    digest: [...new Uint8Array(digest)]
      .map((byte) => byte.toString(16).padStart(2, "0"))
      .join(""),
    body,
  }));
  const bytes = dataUrl.length * 2 + body.byteLength;
  if (bytes <= MAX_CACHE_BYTES) {
    while (
      cache.size >= MAX_CACHE_ENTRIES ||
      cachedBytes + bytes > MAX_CACHE_BYTES
    ) {
      const oldest = cache.keys().next().value!;
      const entry = cache.get(oldest)!;
      cachedBytes -= entry.bytes;
      if (entry.digest && encodedSources.get(entry.digest) === oldest)
        encodedSources.delete(entry.digest);
      cache.delete(oldest);
    }
    const entry: { bytes: number; media: typeof media; digest?: string } = {
      bytes,
      media,
    };
    cache.set(dataUrl, entry);
    cachedBytes += bytes;
    void media.then(
      ({ digest }) => {
        if (cache.get(dataUrl) !== entry) return;
        const header = dataUrl.slice(0, dataUrl.indexOf(","));
        if (!header.split(";").includes("base64")) return;
        entry.digest = digest;
        encodedSources.set(digest, dataUrl);
      },
      () => {
        if (cache.get(dataUrl) !== entry) return;
        cache.delete(dataUrl);
        cachedBytes -= bytes;
      },
    );
  }
  return media;
}

/** The cached representation has already been verified against this digest. */
export function cachedRecoveryEncoding(digest: string): string | undefined {
  const source = encodedSources.get(digest);
  if (source !== undefined) return source.slice(source.indexOf(",") + 1);
}

export interface PackedRecoveryMedia {
  value: unknown;
  digests: Set<string>;
  bodies: Map<string, ArrayBuffer>;
}

/** Copy only the paths that will hold references. Inline fallbacks stay intact. */
export async function packRecoveryMedia(
  value: unknown,
  history: boolean,
  previous: ReadonlySet<string>,
  validatedRecords?: number,
): Promise<PackedRecoveryMedia> {
  const cloned = copyAssetPaths(value, history, validatedRecords);
  const digests = new Set<string>();
  const bodies = new Map<string, ArrayBuffer>();
  const subtle = globalThis.crypto?.subtle;
  for (const { asset, validated } of mediaAssets(
    cloned,
    history,
    validatedRecords,
  )) {
    const source = asset.dataUrl;
    const existing = reference(source);
    if (existing && previous.has(existing)) digests.add(existing);
    if (
      !validated ||
      !subtle ||
      typeof source !== "string" ||
      typeof asset.mime !== "string" ||
      !source.startsWith(`data:${asset.mime}`) ||
      !/^data:[^;,]+(?:;[^,]*)?,/.test(source)
    )
      continue;
    try {
      const { digest, body } = await contentAddress(source, subtle);
      // Preserve the validated logical byte limit for unusual inline encodings
      // whose equivalent Base64 representation would make the snapshot larger.
      const encodedLength =
        `data:${asset.mime};base64,`.length +
        4 * Math.ceil(body.byteLength / 3);
      if (encodedLength > source.length) continue;
      asset.dataUrl = REFERENCE + digest;
      digests.add(digest);
      bodies.set(digest, body);
    } catch {
      // An opaque legacy recovery, or an unavailable WebCrypto implementation,
      // must remain intact and readable using its original inline format.
    }
  }
  return { value: cloned, digests, bodies };
}

export function hydrateRecoveryMedia(
  value: unknown,
  history: boolean,
  bodies: Map<string, ArrayBuffer>,
  encodings: Map<string, string>,
): unknown {
  const cloned = copyAssetPaths(value, history);
  for (const { asset } of mediaAssets(cloned, history)) {
    const digest = reference(asset.dataUrl);
    if (!digest || typeof asset.mime !== "string") continue;
    let encoding = encodings.get(digest);
    if (encoding === undefined) {
      const body = bodies.get(digest);
      if (!body) continue;
      encoding = base64(body);
      encodings.set(digest, encoding);
    }
    asset.dataUrl = `data:${asset.mime};base64,${encoding}`;
  }
  return cloned;
}
