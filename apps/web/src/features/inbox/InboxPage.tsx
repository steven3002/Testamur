import { qorechainTestnet } from "@qorechain/evm";
import { evmAddress } from "bowline";
import { DEFAULT_LOG_BLOCK_RANGE, parseSealKeyFile, type SealKeyFile } from "bowline/seal";
import { useEffect, useState, type ChangeEvent } from "react";
import type { Address, Hex } from "viem";
import { usePublicClient } from "wagmi";

import { REGISTRY_ABI, REGISTRY_ADDRESS, REGISTRY_DEPLOY_BLOCK } from "../../chain/generated/contracts.js";
import { COSMOS_CHAIN_ID } from "../../chain/rest.js";
import { AddressFull } from "../../ui/AddressFull.js";
import { Notice } from "../../ui/Notice.js";
import { refusalFor } from "../../ui/refusals.js";
import { StatusNotice, readStatus, type TranscriptStatus } from "../checker/CheckerPage.js";
import { openTranscript, type IssuedRecord } from "./openTranscript.js";

type Client = NonNullable<ReturnType<typeof usePublicClient>>;

/** Every transcript issued to `recipient`, newest first, read from `Issued` events in RPC-sized block ranges. */
async function listIssued(client: Client, registry: Address, recipient: Address): Promise<IssuedRecord[]> {
  const records: IssuedRecord[] = [];
  for (let to = await client.getBlockNumber(); to >= REGISTRY_DEPLOY_BLOCK; ) {
    const from = to - DEFAULT_LOG_BLOCK_RANGE + 1n > REGISTRY_DEPLOY_BLOCK ? to - DEFAULT_LOG_BLOCK_RANGE + 1n : REGISTRY_DEPLOY_BLOCK;
    const logs = await client.getContractEvents({ address: registry, abi: REGISTRY_ABI, eventName: "Issued", args: { recipient }, fromBlock: from, toBlock: to });
    for (const log of logs.reverse()) {
      const { docHash, issuer, storageURI, envelopeHash } = log.args;
      if (docHash && issuer && storageURI !== undefined && envelopeHash) {
        records.push({ docHash, issuer, recipient, storageURI, envelopeHash, blockNumber: log.blockNumber });
      }
    }
    to = from - 1n;
  }
  return records;
}

interface Opened {
  docHash: Hex;
  url?: string;
  status?: TranscriptStatus;
  error?: string;
}

/** The receiving institution loads its key file, lists its transcripts and opens them in the browser. */
export function InboxPage() {
  const client = usePublicClient({ chainId: qorechainTestnet.id });
  const [keyFile, setKeyFile] = useState<SealKeyFile>();
  const [records, setRecords] = useState<IssuedRecord[]>();
  const [opened, setOpened] = useState<Opened>();
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState<string>();

  useEffect(() => {
    const url = opened?.url;
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [opened]);

  const load = async (event: ChangeEvent<HTMLInputElement>) => {
    setError(undefined);
    setRecords(undefined);
    setOpened(undefined);
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      if (!REGISTRY_ADDRESS || !client) throw new Error("The registry isn't deployed yet.");
      const parsed = parseSealKeyFile(await file.text(), { chainId: COSMOS_CHAIN_ID });
      setKeyFile(parsed);
      setBusy("Looking for transcripts sent to you…");
      setRecords(await listIssued(client, REGISTRY_ADDRESS, evmAddress(parsed.address) as Address));
    } catch (e) {
      setError(refusalFor(e));
    } finally {
      setBusy(undefined);
    }
  };

  const open = async (record: IssuedRecord) => {
    if (!keyFile || !client) return;
    setOpened({ docHash: record.docHash });
    setBusy("Downloading and opening the sealed file in your browser…");
    try {
      const pdf = await openTranscript(record, keyFile);
      const status = await readStatus(client, record.docHash);
      setOpened({ docHash: record.docHash, status, url: URL.createObjectURL(new Blob([new Uint8Array(pdf)], { type: "application/pdf" })) });
    } catch (e) {
      setOpened({ docHash: record.docHash, error: refusalFor(e) });
    } finally {
      setBusy(undefined);
    }
  };

  if (!REGISTRY_ADDRESS) return <Notice tone="warn">The registry isn't deployed yet.</Notice>;
  return (
    <section>
      <h1>Inbox</h1>
      <p className="hint">
        Load the key file the key tool wrote. It is read in this browser only and never uploaded. Transcripts are downloaded sealed and
        opened here; each one is checked against the fingerprints the registrar recorded on QoreChain.
      </p>
      <label className="drop">
        {keyFile ? `Key file for ${keyFile.address}` : "Choose your key file (<address>.sealkey.json)"}
        <input type="file" accept="application/json,.json" hidden onChange={load} />
      </label>
      {busy && <Notice>{busy}</Notice>}
      {error && <Notice tone="bad">{error}</Notice>}
      {records?.length === 0 && <Notice>No transcripts have been issued to this account yet.</Notice>}
      {records && records.length > 0 && (
        <ul className="list">
          {records.map((record) => (
            <li key={record.docHash}>
              <p>
                Fingerprint <code>{record.docHash}</code>, block {record.blockNumber.toString()}
                <br />
                From <AddressFull address={record.issuer} />
              </p>
              <button type="button" disabled={!!busy} onClick={() => open(record)}>
                Open
              </button>
              {opened?.docHash === record.docHash && opened.error && <Notice tone="bad">{opened.error}</Notice>}
              {opened?.docHash === record.docHash && opened.status && <StatusNotice status={opened.status} />}
              {opened?.docHash === record.docHash && opened.url && opened.status?.state === "genuine" && (
                <a href={opened.url} download={`transcript-${record.docHash.slice(2, 10)}.pdf`}>
                  Download the PDF
                </a>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
