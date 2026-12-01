import { qorechainTestnet } from "@qorechain/evm";
import { evmAddress, signText } from "bowline";
import { BadgeCheck, CircleCheck, CircleDashed } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { isAddressEqual, type Address, type Hex } from "viem";
import { useAccount, usePublicClient, useReadContract, useWriteContract } from "wagmi";

import { signingDeadline } from "../../chain/freshness.js";
import { REGISTRY_ABI, REGISTRY_ADDRESS } from "../../chain/generated/contracts.js";
import { COSMOS_CHAIN_ID } from "../../chain/rest.js";
import { AddressFull } from "../../ui/AddressFull.js";
import { EXPLORER } from "../../ui/links.js";
import { ConfirmDialog } from "../../ui/ConfirmDialog.js";
import { Notice } from "../../ui/Notice.js";
import { NeedsWallet, Page, RegistryGate } from "../../ui/Page.js";
import { refusalFor } from "../../ui/refusals.js";
import { SigningSteps } from "../../ui/SigningSteps.js";
import { useStepper, type StepDef } from "../../ui/stepper.js";
import { newNonce } from "../issue/issueText.js";
import { accreditText, withdrawText } from "./accreditText.js";

type Action = "accredit" | "withdraw";

const STEPS: Record<Action, StepDef[]> = {
  accredit: [
    { id: "sign", label: "Sign the accreditation in QoreX", hint: "Waiting for QoreX…" },
    { id: "check", label: "Check the signature on QoreChain" },
    { id: "approve", label: "Approve the transaction in QoreX", hint: "Waiting for QoreX…" },
    { id: "record", label: "Record on QoreChain", hint: "Waiting for the block…" },
  ],
  withdraw: [
    { id: "sign", label: "Sign the withdrawal in QoreX", hint: "Waiting for QoreX…" },
    { id: "check", label: "Check the signature on QoreChain" },
    { id: "approve", label: "Approve the transaction in QoreX", hint: "Waiting for QoreX…" },
    { id: "record", label: "Record on QoreChain", hint: "Waiting for the block…" },
  ],
};

function parseAddress(input: string): Address | undefined {
  try {
    return evmAddress(input.trim()) as Address;
  } catch {
    return undefined;
  }
}

export function AccreditPage() {
  const { address } = useAccount();
  const client = usePublicClient({ chainId: qorechainTestnet.id });
  const { writeContractAsync } = useWriteContract();
  const { data: body } = useReadContract({ address: REGISTRY_ADDRESS, abi: REGISTRY_ABI, functionName: "body", chainId: qorechainTestnet.id });
  const [input, setInput] = useState("");
  const [action, setAction] = useState<Action>("accredit");
  const [confirming, setConfirming] = useState<Action>();
  const [done, setDone] = useState<{ action: Action; tx: Hex; registrar: Address }>();
  const [error, setError] = useState<string>();
  const stepper = useStepper(STEPS[action]);
  const began = useRef(false);

  const registrar = useMemo(() => parseAddress(input), [input]);
  const accredited = useReadContract({
    address: REGISTRY_ADDRESS,
    abi: REGISTRY_ABI,
    functionName: "accredited",
    args: registrar ? [registrar] : undefined,
    chainId: qorechainTestnet.id,
    query: { enabled: !!registrar && !!REGISTRY_ADDRESS },
  });

  const isBody = !!address && !!body && isAddressEqual(address, body);

  const begin = (id: string) => {
    began.current = true;
    stepper.start(id);
  };

  const run = async (which: Action) => {
    setConfirming(undefined);
    setAction(which);
    setError(undefined);
    setDone(undefined);
    stepper.reset();
    began.current = false;
    try {
      if (!REGISTRY_ADDRESS || !client || !address) throw new Error("Connect QoreX on the testnet first.");
      let target: Address;
      try {
        target = evmAddress(input.trim()) as Address;
      } catch {
        throw new Error("Enter the registrar's address, as 0x… or qor1….");
      }
      const isAccredited = await client.readContract({ address: REGISTRY_ADDRESS, abi: REGISTRY_ABI, functionName: "accredited", args: [target] });
      if (which === "accredit" && isAccredited) throw new Error("This registrar is already accredited.");
      if (which === "withdraw" && !isAccredited) throw new Error("This registrar isn't accredited.");
      const nonce = newNonce();
      const deadline = await signingDeadline(client);
      const text = (which === "accredit" ? accreditText : withdrawText)(REGISTRY_ADDRESS, address, target, nonce, deadline);
      begin("sign");
      const signed = await signText({ chainId: COSMOS_CHAIN_ID, signer: address, text });
      begin("check");
      const call = { address: REGISTRY_ADDRESS, abi: REGISTRY_ABI, functionName: which, args: [target, nonce, deadline, signed.pqSignatureHex] } as const;
      await client.simulateContract({ ...call, account: address });
      begin("approve");
      const tx = await writeContractAsync({ ...call, chainId: qorechainTestnet.id });
      begin("record");
      const receipt = await client.waitForTransactionReceipt({ hash: tx });
      if (receipt.status !== "success") throw new Error("The transaction was reverted, so nothing was recorded.");
      stepper.finish();
      setDone({ action: which, tx, registrar: target });
      void accredited.refetch();
    } catch (e) {
      const message = refusalFor(e);
      if (began.current) stepper.fail(message);
      else setError(message);
    }
  };

  // Why the buttons are off, in words under them.
  const reason = !address
    ? undefined
    : body && !isBody
      ? "The connected account isn't the accrediting body, so the registry will refuse it."
      : !registrar
        ? input
          ? "Enter the registrar's address, as 0x… or qor1…."
          : "Enter a registrar's address first."
        : undefined;
  const busy = stepper.running;
  const known = accredited.data;

  return (
    <RegistryGate>
      <Page
        title="Accredit a registrar"
        intro="The accrediting body approves a registrar by signing an accreditation with its post-quantum key in QoreX, and can withdraw it the same way. The registry checks the signature against the key it pinned when it was deployed."
      >
        <div className="card">
          <p className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-muted">
            <BadgeCheck className="h-4 w-4" aria-hidden="true" />
            Accrediting body
          </p>
          {body && (
            <p className="mt-2 text-sm">
              <AddressFull address={body} />
            </p>
          )}
          {address && body && isBody && <p className="mt-3 flex items-center gap-2 text-sm font-semibold text-genuine"><CircleCheck className="h-5 w-5" aria-hidden="true" />You are the accrediting body this registry pinned.</p>}
          {address && body && !isBody && <Notice tone="warn">The connected account isn't the accrediting body, so the registry will refuse it.</Notice>}
        </div>

        {!address ? (
          <NeedsWallet>Connect QoreX with the accrediting body's account to accredit or withdraw a registrar.</NeedsWallet>
        ) : (
          <div className="card">
            <label htmlFor="registrar" className="field-label">
              Registrar address
            </label>
            <input id="registrar" type="text" className="input mono" autoComplete="off" spellCheck={false} value={input} onChange={(e) => setInput(e.target.value)} placeholder="0x… or qor1…" />
            {registrar && (
              <div className="mt-3 text-sm">
                <AddressFull address={registrar} />
                <p className={`mt-2 flex items-center gap-2 font-semibold ${known ? "text-genuine" : "text-muted"}`}>
                  {known ? <CircleCheck className="h-5 w-5" aria-hidden="true" /> : <CircleDashed className="h-5 w-5" aria-hidden="true" />}
                  {known === undefined ? "Reading its status…" : known ? "Accredited" : "Not accredited yet"}
                </p>
              </div>
            )}
            <div className="mt-5 flex flex-wrap gap-3">
              <button type="button" className="btn btn-primary" disabled={!!reason || busy || known === true} onClick={() => setConfirming("accredit")}>
                Accredit…
              </button>
              <button type="button" className="btn btn-quiet" disabled={!!reason || busy || known === false} onClick={() => setConfirming("withdraw")}>
                Withdraw accreditation…
              </button>
            </div>
            {reason && <p className="help mt-3">{reason}</p>}
            {error && <Notice tone="bad">{error} <strong>Nothing was recorded.</strong></Notice>}
          </div>
        )}

        {stepper.started && <SigningSteps defs={STEPS[action]} state={stepper.state} doneNote="Recorded on QoreChain." />}
        {done && (
          <div className="card border-genuine bg-genuine-tint">
            <h2 className="!text-3xl text-genuine">{done.action === "accredit" ? "Accredited" : "Accreditation withdrawn"}</h2>
            <p className="mt-2 text-base">
              {done.action === "accredit"
                ? "This registrar can now issue transcripts."
                : "This registrar can no longer issue. Transcripts it already issued stay on record and show the withdrawal."}
            </p>
            <p className="mt-3 text-sm">
              <AddressFull address={done.registrar} />
            </p>
            <p className="mono mt-3 break-all text-xs text-muted">Transaction {done.tx}</p>
            <p className="mt-2 text-sm">
              <a href={EXPLORER} target="_blank" rel="noreferrer">
                Open the QoreChain explorer<span className="sr-only"> (opens in a new tab)</span>
              </a>
            </p>
          </div>
        )}
      </Page>

      <ConfirmDialog
        open={confirming === "accredit"}
        title="Accredit this registrar?"
        confirmLabel="Accredit this registrar"
        cancelLabel="Cancel"
        onConfirm={() => void run("accredit")}
        onCancel={() => setConfirming(undefined)}
      >
        {registrar && <p><AddressFull address={registrar} /></p>}
        <p>It will be able to issue transcripts that anyone can check. The accrediting body can withdraw the accreditation later.</p>
      </ConfirmDialog>
      <ConfirmDialog
        open={confirming === "withdraw"}
        title="Withdraw this accreditation?"
        confirmLabel="Withdraw accreditation"
        cancelLabel="Keep it"
        danger
        onConfirm={() => void run("withdraw")}
        onCancel={() => setConfirming(undefined)}
      >
        {registrar && <p><AddressFull address={registrar} /></p>}
        <p>The registrar can no longer issue transcripts. Transcripts it already issued stay on record and show a warning with the withdrawal date.</p>
      </ConfirmDialog>
    </RegistryGate>
  );
}
