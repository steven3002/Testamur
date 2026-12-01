/** `0x9a3F…c1D2`: the first and last characters of an address, for places where the full one is in the details. */
export function shortAddress(address: string): string {
  return address.length <= 14 ? address : `${address.slice(0, 6)}…${address.slice(-4)}`;
}

/** `5.2 MB` with a non-breaking space. Sizes use powers of 1,000 for MB, as the 5 MB limit is stated. */
export function formatSize(bytes: number): string {
  if (bytes < 1000) return `${bytes} bytes`;
  if (bytes < 1_000_000) return `${(bytes / 1000).toFixed(1)} kB`;
  return `${(bytes / 1_000_000).toFixed(1)} MB`;
}

/** Groups a 0x hash in fours so a person can read or copy it in pieces. */
export function hashInFours(hash: string): string {
  const body = hash.startsWith("0x") ? hash.slice(2) : hash;
  return (hash.startsWith("0x") ? "0x " : "") + (body.match(/.{1,4}/g) ?? []).join(" ");
}
