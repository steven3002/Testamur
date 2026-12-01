import { evmAddress, nativeAddress } from "bowline";

import { CopyButton } from "./CopyButton.js";

/** Splits a hex string after its 0x prefix into groups of four, so people can compare it by eye. */
export function groupOfFour(value: string): string {
  const body = value.startsWith("0x") ? value.slice(2) : value;
  const groups = body.match(/.{1,4}/g) ?? [];
  return (value.startsWith("0x") ? "0x " : "") + groups.join(" ");
}

/** A full address, never shortened, in both its 0x and qor1 forms. */
export function AddressFull({ address, copy = false }: { address: string; copy?: boolean }) {
  let evm = address;
  let qor = "";
  try {
    evm = evmAddress(address);
    qor = nativeAddress(address);
  } catch {
    return <span className="mono break-all">{address}</span>;
  }
  return (
    <span className="inline-block max-w-full align-top">
      <span className="mono block break-words" title={qor}>
        {groupOfFour(evm)}
      </span>
      <span className="mono block break-all text-xs text-muted">{qor}</span>
      {copy && (
        <span className="mt-1 block">
          <CopyButton value={evm} what="address" />
        </span>
      )}
    </span>
  );
}
