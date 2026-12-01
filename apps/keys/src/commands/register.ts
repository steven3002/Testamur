import { StargateClient } from "@cosmjs/stargate";
import { registerSealKey, sealKeyFileName, sealKeyFileText } from "bowline/seal/node";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

import type { Network } from "../cli.js";
import { readMnemonic } from "../mnemonicPrompt.js";

export interface RegisterOptions {
  accountIndex: number;
  sealIndex?: number;
  expectedAddress?: string;
  outDir: string;
}

/**
 * Registers the institution's encryption key and writes its card and key file.
 * The mnemonic lives only in memory for the length of this call.
 */
export async function register(options: RegisterOptions, network: Network): Promise<void> {
  const mnemonic = await readMnemonic();
  const transport = await StargateClient.connect(network.rpc);
  let result;
  try {
    console.log("Registering on QoreChain testnet. This sends up to two transactions and takes about 20 seconds…");
    result = await registerSealKey({
      mnemonic,
      accountIndex: options.accountIndex,
      sealIndex: options.sealIndex,
      expectedAddress: options.expectedAddress,
      chainId: network.chainId,
      rest: network.rest,
      transport,
    });
  } finally {
    transport.disconnect();
  }

  mkdirSync(options.outDir, { recursive: true, mode: 0o700 });
  const keyPath = resolve(join(options.outDir, sealKeyFileName(result.address)));
  const keyText = sealKeyFileText(result.keyFile);
  if (existsSync(keyPath) && readFileSync(keyPath, "utf8") !== keyText) {
    throw new Error(
      `${keyPath} already holds a different key. Move it somewhere safe first: it still opens transcripts sealed to the old key.`,
    );
  }
  writeFileSync(keyPath, keyText, { mode: 0o600 });
  const cardPath = resolve(join(options.outDir, "card.json"));
  writeFileSync(cardPath, `${JSON.stringify(result.card, null, 2)}\n`);

  console.log(`Account:         ${result.address}  (${result.evmAddress})`);
  console.log(`ML-DSA-87 key:   ${result.pqcTxHash ? `registered, transaction ${result.pqcTxHash}` : "already registered"}`);
  console.log(`ML-KEM-1024 key: ${result.kemTxHash ? `registered, transaction ${result.kemTxHash}` : "already registered"}`);
  console.log(`Recipient card:  ${cardPath}`);
  console.log(`Key file:        ${keyPath}`);
  console.log("");
  console.log("Next: open Testamur's Card page, connect this account in QoreX and publish card.json.");
  console.log("Keep the key file on this device only. Anyone holding it can open transcripts sealed to you.");
  console.log(`If it is lost, run register again with the same mnemonic and --seal-index ${result.keyFile.index} to make it again.`);
}
