/** Where Testamur is willing to download a sealed file from. */

/** Vercel Blob's host for a public store: `<store id>.public.blob.vercel-storage.com`. */
const BLOB_HOST_SUFFIX = ".public.blob.vercel-storage.com";
/** Local test stores never leave the machine, so plain http is allowed for them. */
const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]"]);

/** Matches the registry's own limit on a storage URI. */
export const MAX_STORAGE_URL_LENGTH = 512;

export const UNTRUSTED_STORAGE_MESSAGE = "This transcript's storage address isn't one Testamur trusts, so the file wasn't downloaded.";

/**
 * The address a registrar records on chain is whatever they typed, so it is checked before anything is
 * fetched: https from the public Blob store, with no credentials in it, or loopback for local testing.
 * Other addresses could reveal who opens a transcript, or be a data or script URL.
 */
export function assertStorageUrl(value: string): URL {
  const refuse = () => new Error(UNTRUSTED_STORAGE_MESSAGE);
  if (typeof value !== "string" || value.length === 0 || value.length > MAX_STORAGE_URL_LENGTH) throw refuse();
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw refuse();
  }
  if (url.username !== "" || url.password !== "") throw refuse();
  const store = url.protocol === "https:" && url.hostname.endsWith(BLOB_HOST_SUFFIX) && url.hostname.length > BLOB_HOST_SUFFIX.length;
  const local = (url.protocol === "http:" || url.protocol === "https:") && LOOPBACK_HOSTS.has(url.hostname);
  if (!store && !local) throw refuse();
  return url;
}
