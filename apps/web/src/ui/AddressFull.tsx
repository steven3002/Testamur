import { evmAddress, nativeAddress } from "bowline";

/** Splits a hex string after its 0x prefix into groups of four, so people can compare it by eye. */
export function groupOfFour(value: string): string {
  const body = value.startsWith("0x") ? value.slice(2) : value;
  const groups = body.match(/.{1,4}/g) ?? [];
  return (value.startsWith("0x") ? "0x " : "") + groups.join(" ");
}

/** A full address, never shortened, in both its 0x and qor1 forms. */
export function AddressFull({ address }: { address: string }) {
  let evm = address;
  let qor = "";
  try {
    evm = evmAddress(address);
    qor = nativeAddress(address);
  } catch {
    return <span className="mono">{address}</span>;
  }
  return (
    <span className="mono" title={qor}>
      {groupOfFour(evm)}
      <br />
      <small>{qor}</small>
    </span>
  );
}
