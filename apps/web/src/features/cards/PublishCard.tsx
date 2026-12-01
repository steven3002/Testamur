import { qorechainTestnet } from "@qorechain/evm";
import { nativeAddress } from "bowline";
import { cardBytes, cardFromBytes, isQoreSealError, type RecipientCard } from "bowline/seal";
import { CircleCheck, CircleDashed, KeyRound } from "lucide-react";
import { useRef, useState } from "react";
import { bytesToHex, type Hex } from "viem";
import { useAccount, usePublicClient, useWriteContract } from "wagmi";

import { REGISTRY_ABI, REGISTRY_ADDRESS } from "../../chain/generated/contracts.js";
import { COSMOS_CHAIN_ID } from "../../chain/rest.js";
import { AddressFull } from "../../ui/AddressFull.js";
import { CopyButton } from "../../ui/CopyButton.js";
import { FileButton } from "../../ui/FileButton.js";
import { EXPLORER } from "../../ui/links.js";
import { Notice } from "../../ui/Notice.js";
import { NeedsWallet, Page, RegistryGate } from "../../ui/Page.js";
import { refusalFor } from "../../ui/refusals.js";
import { SigningSteps } from "../../ui/SigningSteps.js";
import { useStepper, type StepDef } from "../../ui/stepper.js";
import { readCard } from "./readCard.js";

const STEPS: StepDef[] = [
  { id: "approve", label: "Approve the transaction in QoreX", hint: "Waiting for QoreX…" },
  { id: "record", label: "Record on QoreChain", hint: "Waiting for the block…" },
  { id: "readback", label: "Read the card back from the registry", hint: "Reading the card back from the registry…" },
];

const KEY_COMMAND = "pnpm --filter keys start register --out ~/testamur-keys --index 0 --address <the qor1 address QoreX shows>";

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
  const [done, setDone] = useState<{ tx: Hex; block: bigint }>();
  const [error, setError] = useState<string>();
  const stepper = useStepper(STEPS);
  const began = useRef(false);

  const owner = address ? nativeAddress(address) : undefined;
  const wrongAccount = !!card && !!owner && card.address !== owner;

  const begin = (id: string) => {
    began.current = true;
    stepper.start(id);
  };

  const read = async (file: File) => {
    setCard(undefined);
    setDone(undefined);
    setError(undefined);
    stepper.reset();
    began.current = false;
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
    stepper.reset();
    began.current = false;
    try {
      if (!REGISTRY_ADDRESS || !client || !address || !card) throw new Error("Connect QoreX on the testnet and choose card.json first.");
      const call = { address: REGISTRY_ADDRESS, abi: REGISTRY_ABI, functionName: "publishCard", args: [bytesToHex(cardBytes(card))] } as const;
      await client.simulateContract({ ...call, account: address });
      begin("approve");
      const tx = await writeContractAsync({ ...call, chainId: qorechainTestnet.id });
      begin("record");
      const receipt = await client.waitForTransactionReceipt({ hash: tx });
      if (receipt.status !== "success") throw new Error("The transaction was reverted, so the card wasn't published.");
      begin("readback");
      const registry = REGISTRY_ADDRESS;
      const found = await readBack(() => readCard(client, registry, address));
      stepper.finish();
      setDone({ tx, block: found.blockNumber });
    } catch (e) {
      const message = refusalFor(e);
      if (began.current) stepper.fail(message);
      else setError(message);
    }
  };

  const reason = !address ? "Connect QoreX with the institution's account first." : !card ? "Choose card.json first." : wrongAccount ? "This card belongs to another account." : undefined;

  return (
    <RegistryGate>
      <Page
        title="Set up your institution"
        intro="Three steps, once. The key tool registers your encryption key on your own machine; you publish the card it wrote here, from the same account; then registrars can seal transcripts to you."
      >
        <section aria-labelledby="c1" className="card">
          <h2 id="c1" className="flex items-center gap-3 !text-2xl !normal-case !tracking-normal sm:!text-3xl">
            <KeyRound className="h-6 w-6 text-violet-deep" aria-hidden="true" />
            1. Register your encryption key
          </h2>
          <p className="mt-3 text-base text-ink">
            Run the key tool on your own machine. It registers your post-quantum encryption key and writes <code>card.json</code> and your key
            file.
          </p>
          <p className="mono mt-3 break-words rounded-2xl bg-mist p-3 text-sm">{KEY_COMMAND}</p>
          <div className="mt-2">
            <CopyButton value={KEY_COMMAND} what="command" />
          </div>
          <p className="help mt-3">Your mnemonic stays on that machine. This website never asks for it.</p>
        </section>

        <section aria-labelledby="c2" className="card">
          <h2 id="c2" className="!text-2xl !normal-case !tracking-normal sm:!text-3xl">
            2. Publish your card
          </h2>
          <p className="mt-3 text-base text-ink">The card holds only public keys. Publish it from the same account, in QoreX.</p>
          {!address ? (
            <div className="mt-4">
              <NeedsWallet>Connect QoreX with your institution's account to publish its card.</NeedsWallet>
            </div>
          ) : (
            <>
              <div className="mt-4">
                <FileButton label="Choose card.json" accept="application/json,.json" onFile={(file) => void read(file)} />
              </div>
              {card && (
                <div className="mt-4 rounded-2xl bg-mist p-4 text-sm">
                  <p className="font-semibold">Card for</p>
                  <p className="mt-1">
                    <AddressFull address={card.address} />
                  </p>
                  <p className="mt-2 text-muted">Signed {card.issuedAt}</p>
                </div>
              )}
              {wrongAccount && card && (
                <Notice tone="warn">
                  This card belongs to {card.address}. Connect that account in QoreX to publish it.
                </Notice>
              )}
              <div className="mt-5">
                <button type="button" className="btn btn-primary" disabled={!!reason || stepper.running || !!done} onClick={() => void publish()}>
                  Publish card
                </button>
                {reason && <p className="help mt-3">{reason}</p>}
              </div>
              {error && (
                <Notice tone="bad">
                  {error} <strong>Nothing was recorded.</strong>
                </Notice>
              )}
            </>
          )}
        </section>

        {stepper.started && <SigningSteps defs={STEPS} state={stepper.state} twice={false} doneNote="Card published." />}
        {done && (
          <div className="card border-genuine bg-genuine-tint">
            <h2 className="!text-3xl text-genuine">Card published</h2>
            <p className="mt-2 text-base">Published in block {done.block.toString()} and read back from the registry. Registrars can now seal transcripts to you.</p>
            <p className="mono mt-3 break-all text-xs text-muted">Transaction {done.tx}</p>
            <p className="mt-2 text-sm">
              <a href={EXPLORER} target="_blank" rel="noreferrer">
                Open the QoreChain explorer<span className="sr-only"> (opens in a new tab)</span>
              </a>
            </p>
          </div>
        )}

        <section aria-labelledby="c3" className="card">
          <h2 id="c3" className="flex items-center gap-3 !text-2xl !normal-case !tracking-normal sm:!text-3xl">
            {done ? <CircleCheck className="h-6 w-6 text-genuine" aria-hidden="true" /> : <CircleDashed className="h-6 w-6 text-muted" aria-hidden="true" />}
            3. Keep your key file safe
          </h2>
          <p className="mt-3 text-base text-ink">
            <code>&lt;address&gt;.sealkey.json</code> opens the transcripts sealed to you. Keep it on your own device, like a private key. If it is lost,
            the README explains how to get the same file back.
          </p>
        </section>
      </Page>
    </RegistryGate>
  );
}
