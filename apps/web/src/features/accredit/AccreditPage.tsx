import { qorechainTestnet } from "@qorechain/evm";
import { evmAddress, signText } from "bowline";
import { useState } from "react";
import { isAddressEqual, type Address, type Hex } from "viem";
import { useAccount, usePublicClient, useReadContract, useWriteContract } from "wagmi";

import { signingDeadline } from "../../chain/freshness.js";
import { REGISTRY_ABI, REGISTRY_ADDRESS } from "../../chain/generated/contracts.js";
import { COSMOS_CHAIN_ID } from "../../chain/rest.js";
import { AddressFull } from "../../ui/AddressFull.js";
import { Notice } from "../../ui/Notice.js";
import { refusalFor } from "../../ui/refusals.js";
import { newNonce } from "../issue/issueText.js";
import { accreditText, withdrawText } from "./accreditText.js";

type Action = "accredit" | "withdraw";

export function AccreditPage() {
  const { address } = useAccount();
  const client = usePublicClient({ chainId: qorechainTestnet.id });
  const { writeContractAsync } = useWriteContract();
  const { data: body } = useReadContract({ address: REGISTRY_ADDRESS, abi: REGISTRY_ABI, functionName: "body", chainId: qorechainTestnet.id });
  const [input, setInput] = useState("");
  const [step, setStep] = useState<string>();
  const [done, setDone] = useState<{ action: Action; tx: Hex }>();
  const [error, setError] = useState<string>();

  const isBody = !!address && !!body && isAddressEqual(address, body);

  const run = async (action: Action) => {
    setError(undefined);
    setDone(undefined);
    try {
      if (!REGISTRY_ADDRESS || !client || !address) throw new Error("Connect QoreX on the testnet first.");
      let registrar: Address;
      try {
        registrar = evmAddress(input.trim()) as Address;
      } catch {
        throw new Error("Enter the registrar's address, as 0x… or qor1….");
      }
      const accredited = await client.readContract({ address: REGISTRY_ADDRESS, abi: REGISTRY_ABI, functionName: "accredited", args: [registrar] });
      if (action === "accredit" && accredited) throw new Error("This registrar is already accredited.");
      if (action === "withdraw" && !accredited) throw new Error("This registrar isn't accredited.");
      const nonce = newNonce();
      const deadline = await signingDeadline(client);
      const text = (action === "accredit" ? accreditText : withdrawText)(REGISTRY_ADDRESS, address, registrar, nonce, deadline);
      setStep(action === "accredit" ? "Sign the accreditation in QoreX…" : "Sign the withdrawal in QoreX…");
      const signed = await signText({ chainId: COSMOS_CHAIN_ID, signer: address, text });
      setStep("Checking the signature on QoreChain…");
      const call = { address: REGISTRY_ADDRESS, abi: REGISTRY_ABI, functionName: action, args: [registrar, nonce, deadline, signed.pqSignatureHex] } as const;
      await client.simulateContract({ ...call, account: address });
      setStep("Approve the transaction in QoreX…");
      const tx = await writeContractAsync({ ...call, chainId: qorechainTestnet.id });
      setStep("Waiting for the block…");
      const receipt = await client.waitForTransactionReceipt({ hash: tx });
      if (receipt.status !== "success") throw new Error("The transaction was reverted, so nothing was recorded.");
      setDone({ action, tx });
    } catch (e) {
      setError(refusalFor(e));
    } finally {
      setStep(undefined);
    }
  };

  if (!REGISTRY_ADDRESS) return <Notice tone="warn">The registry isn't deployed yet.</Notice>;
  return (
    <section>
      <h1>Accredit or withdraw a registrar</h1>
      <p className="hint">
        The accrediting body approves a registrar by signing an accreditation text with its post-quantum key in QoreX, and can withdraw
        it the same way. The registry checks the signature against the key it pinned when it was deployed. A withdrawn registrar can no
        longer issue; transcripts already issued stay on record and show the withdrawal.
      </p>
      {body && (
        <p>
          Accrediting body: <AddressFull address={body} />
        </p>
      )}
      {address && body && !isBody && <Notice tone="warn">The connected account isn't the accrediting body, so the registry will refuse it.</Notice>}
      <label htmlFor="registrar">Registrar address</label>
      <input id="registrar" type="text" value={input} onChange={(e) => setInput(e.target.value)} placeholder="0x… or qor1…" />
      <button type="button" disabled={!address || !input || !!step} onClick={() => run("accredit")}>
        Sign and accredit
      </button>{" "}
      <button type="button" disabled={!address || !input || !!step} onClick={() => run("withdraw")}>
        Sign and withdraw
      </button>
      {step && <Notice>{step}</Notice>}
      {done && (
        <Notice tone="ok">
          {done.action === "accredit" ? "Accredited." : "Accreditation withdrawn."} Transaction <code>{done.tx}</code>
        </Notice>
      )}
      {error && <Notice tone="bad">{error}</Notice>}
    </section>
  );
}
