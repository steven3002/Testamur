/** QoreChain testnet REST, called straight from the browser (it sends CORS headers). */
export const REST = "https://api-testnet.qore.host";
export const COSMOS_CHAIN_ID = "qorechain-diana";

export interface KemKey {
  registered: boolean;
  algorithmId?: number;
  publicKeyBytes?: number;
  registeredHeight?: bigint;
}

/** The ML-KEM key an account has registered, from `/qorechain/pqc/v1/kem/<address>`. */
export async function fetchKemKey(address: string): Promise<KemKey> {
  const res = await fetch(`${REST}/qorechain/pqc/v1/kem/${encodeURIComponent(address)}`);
  const body = (await res.json().catch(() => ({}))) as {
    found?: boolean;
    key?: { algorithm_id?: number | string; public_key?: string; registered_height?: string } | null;
  };
  if (body.found === false) return { registered: false };
  if (!res.ok || body.found !== true || !body.key?.public_key) {
    throw new Error(`QoreChain's key registry didn't answer for ${address} (HTTP ${res.status}).`);
  }
  return {
    registered: true,
    algorithmId: Number(body.key.algorithm_id),
    publicKeyBytes: atob(body.key.public_key).length,
    registeredHeight: BigInt(body.key.registered_height || "0"),
  };
}
