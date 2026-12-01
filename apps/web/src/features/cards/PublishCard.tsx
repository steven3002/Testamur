import { qorechainTestnet } from "@qorechain/evm";
import { nativeAddress } from "bowline";
import { cardBytes, cardFromBytes, findCard, isQoreSealError, type RecipientCard } from "bowline/seal";
import { useState, type ChangeEvent } from "react";
import { bytesToHex, type Hex } from "viem";
import { useAccount, usePublicClient, useWriteContract } from "wagmi";

import { REGISTRY_ABI, REGISTRY_ADDRESS, REGISTRY_DEPLOY_BLOCK } from "../../chain/generated/contracts.js";
import { COSMOS_CHAIN_ID } from "../../chain/rest.js";
import { Notice } from "../../ui/Notice.js";
import { refusalFor } from "../../ui/refusals.js";

/** Retries a card read a few times: the RPC can answer from a block just behind the receipt it returned. */
async function readBack<T>(read: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await read();
    } catch (e) {
      if (attempt === 4 || !isQoreSealError(e, "CARD_INVALID")) throw e;
      await new Promise((resolve) => setTimeout(resolve, 2500));
    }
  }
}

/** The receiving institution publishes the card the key tool wrote, so registrars can seal to it. */
export function PublishCard() {
  const { address } = useAccount();
  const client = usePublicClient({ chainId: qorechainTestnet.id });
  const { writeContractAsync } = useWriteContract();
  const [card, setCard] = useState<RecipientCard>();
  const [step, setStep] = useState<string>();
  const [done, setDone] = useState<{ tx: Hex; block: bigint }>();
  const [error, setError] = useState<string>();

  const owner = address ? nativeAddress(address) : undefined;
  const wrongAccount = !!card && !!owner && card.address !== owner;

  const read = async (event: ChangeEvent<HTMLInputElement>) => {
    setCard(undefined);
    setDone(undefined);
    setError(undefined);
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const opened = cardFromBytes(new Uint8Array(await file.arrayBuffer()));
      if (opened.chainId !== COSMOS_CHAIN_ID) throw new Error(`This card is for ${opened.chainId}, not the QoreChain testnet.`);
      setCard(opened);
    } catch (e) {
      setError(refusalFor(e));
    }
  };

  const publish = async () => {
    setError(undefined);
    try {
      if (!REGISTRY_ADDRESS || !client || !address || !card) throw new Error("Connect QoreX on the testnet and choose card.json first.");
      const call = { address: REGISTRY_ADDRESS, abi: REGISTRY_ABI, functionName: "publishCard", args: [bytesToHex(cardBytes(card))] } as const;
      await client.simulateContract({ ...call, account: address });
      setStep("Approve the transaction in QoreX…");
      const tx = await writeContractAsync({ ...call, chainId: qorechainTestnet.id });
      setStep("Waiting for the block…");
      const receipt = await client.waitForTransactionReceipt({ hash: tx });
      if (receipt.status !== "success") throw new Error("The transaction was reverted, so the card wasn't published.");
      setStep("Reading the card back from the registry…");
      const registry = REGISTRY_ADDRESS;
      const found = await readBack(() =>
        findCard({ publicClient: client, contract: registry, account: address, fromBlock: REGISTRY_DEPLOY_BLOCK, toBlock: receipt.blockNumber }),
      );
      setDone({ tx, block: found.blockNumber });
    } catch (e) {
      setError(refusalFor(e));
    } finally {
      setStep(undefined);
    }
  };

  if (!REGISTRY_ADDRESS) return <Notice tone="warn">The registry isn't deployed yet.</Notice>;
  return (
    <section>
      <h1>Publish your encryption card</h1>
      <p className="hint">
        Run the key tool on your own machine first: it registers your post-quantum encryption key and writes <code>card.json</code>{" "}
        and your key file. Publish the card here from the same account, so registrars can seal transcripts to you. The card holds only
        public keys; keep the key file on your device.
      </p>
      <label className="drop">
        {card ? `Card for ${card.address}, signed ${card.issuedAt}` : "Choose card.json"}
        <input type="file" accept="application/json,.json" hidden onChange={read} />
      </label>
      {wrongAccount && <Notice tone="warn">This card belongs to {card.address}. Connect that account in QoreX to publish it.</Notice>}
      <button type="button" disabled={!address || !card || wrongAccount || !!step} onClick={publish}>
        Publish card
      </button>
      {step && <Notice>{step}</Notice>}
      {done && (
        <Notice tone="ok">
          Published in block {done.block.toString()} and read back from the registry. Registrars can now seal transcripts to you.
          Transaction <code>{done.tx}</code>
        </Notice>
      )}
      {error && <Notice tone="bad">{error}</Notice>}
    </section>
  );
}
