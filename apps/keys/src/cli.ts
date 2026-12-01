import { parseArgs } from "node:util";

import { register } from "./commands/register.js";
import { status } from "./commands/status.js";

/** QoreChain testnet: the only network Testamur runs on. */
const NETWORK = {
  chainId: "qorechain-diana",
  rest: "https://api-testnet.qore.host",
  rpc: "https://rpc-testnet.qore.host",
  evmRpc: "https://evm-testnet.qore.host",
} as const;

export type Network = typeof NETWORK;

const USAGE = `Testamur key tool (QoreChain testnet)

  register --out <folder> [--index <n>] [--address <qor1… or 0x…>] [--seal-index <n>]
      Reads your mnemonic from a hidden prompt, registers the account's ML-KEM-1024
      encryption key (and its ML-DSA-87 key, if it has none yet), signs its recipient
      card and writes card.json and <address>.sealkey.json to --out.
      --out         a folder on this device, outside the repository and any synced folder
      --index       the account's HD index, as in QoreX (default 0)
      --address     the address QoreX shows; registration stops if the mnemonic gives another
      --seal-index  a new encryption key index, to replace a lost or exposed key file

  status <qor1… or 0x…>
      Shows the account's registered ML-KEM key and its published recipient card.
`;

function whole(value: string | undefined, name: string): number | undefined {
  if (value === undefined) return undefined;
  if (!/^\d+$/.test(value)) throw new Error(`${name} must be a whole number.`);
  return Number(value);
}

async function main(argv: string[]): Promise<void> {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      index: { type: "string" },
      "seal-index": { type: "string" },
      address: { type: "string" },
      out: { type: "string" },
      help: { type: "boolean", short: "h" },
    },
  });
  const [command, ...rest] = positionals;
  if (values.help || !command) {
    console.log(USAGE);
    return;
  }
  if (command === "register") {
    if (!values.out) throw new Error("Choose the folder for card.json and the key file with --out <folder>.");
    await register({
      accountIndex: whole(values.index, "--index") ?? 0,
      sealIndex: whole(values["seal-index"], "--seal-index"),
      expectedAddress: values.address,
      outDir: values.out,
    }, NETWORK);
  } else if (command === "status" && rest.length === 1) {
    await status(rest[0], NETWORK);
  } else {
    throw new Error(`Unknown command. ${USAGE}`);
  }
}

main(process.argv.slice(2)).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
