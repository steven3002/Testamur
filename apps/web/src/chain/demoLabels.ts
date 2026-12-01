import { isAddressEqual, type Address } from "viem";

/**
 * Labels for the testnet demo accounts listed in the README. The chain holds no names, so these come from this
 * site, and wherever one is shown it says so. Only these demo accounts have labels: no real institution is named.
 */
const LABELS: { address: Address; label: string }[] = [
  { address: "0x12dc9674212Db86EB4A3Ee9d6fF06d9Da914eF9b", label: "Demo accrediting body" },
  { address: "0x228bFAE0323574366FAa65bbD4BC7f860B3488E8", label: "Demo registrar" },
  { address: "0xFDAe8314aED2E5B08857A00319cb5002f3e878BA", label: "Second demo registrar" },
  { address: "0xc6f31E6F3012bfEb958Bfd509d08376bF9DEa6Fc", label: "Demo receiving institution" },
  { address: "0xe10E694f98f7afA79dFec249C2B49bF3CacE9409", label: "Second demo institution" },
];

export const LABEL_NOTE = "label from this site, not on chain";

export function demoLabel(address: string | undefined): string | undefined {
  if (!address) return undefined;
  try {
    return LABELS.find((entry) => isAddressEqual(entry.address, address as Address))?.label;
  } catch {
    return undefined;
  }
}
