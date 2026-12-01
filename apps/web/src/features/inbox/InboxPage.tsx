import { qorechainTestnet } from "@qorechain/evm";
import { evmAddress } from "bowline";
import { parseSealKeyFile, type SealKeyFile } from "bowline/seal";
import { useEffect, useState, type ChangeEvent } from "react";
import type { Address, Hex } from "viem";
import { usePublicClient } from "wagmi";

import { REGISTRY_ADDRESS } from "../../chain/generated/contracts.js";
import { COSMOS_CHAIN_ID } from "../../chain/rest.js";
import { AddressFull } from "../../ui/AddressFull.js";
import { Notice } from "../../ui/Notice.js";
import { formatDate, refusalFor } from "../../ui/refusals.js";
import { StatusNotice, readStatus, type TranscriptStatus } from "../checker/CheckerPage.js";
import { INBOX_PAGE_SIZE, listInbox } from "./listInbox.js";
import { openTranscript, type IssuedRecord } from "./openTranscript.js";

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
  const [total, setTotal] = useState(0);
  const [checkedBlock, setCheckedBlock] = useState<bigint>();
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
      const page = await listInbox(client, REGISTRY_ADDRESS, evmAddress(parsed.address) as Address);
      setRecords(page.records);
      setTotal(page.total);
      setCheckedBlock(page.checkedBlock);
    } catch (e) {
      setError(refusalFor(e));
    } finally {
      setBusy(undefined);
    }
  };

  const more = async () => {
    if (!keyFile || !client || !REGISTRY_ADDRESS || !records) return;
    setError(undefined);
    setBusy("Loading more transcripts…");
    try {
      const page = await listInbox(client, REGISTRY_ADDRESS, evmAddress(keyFile.address) as Address, records.length, INBOX_PAGE_SIZE);
      const seen = new Set(records.map((r) => r.docHash));
      setRecords([...records, ...page.records.filter((r) => !seen.has(r.docHash))]);
      setTotal(page.total);
      setCheckedBlock(page.checkedBlock);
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
      {records?.length === 0 && (
        <Notice>No transcripts have been issued to this account yet. Checked at block {checkedBlock?.toString()}.</Notice>
      )}
      {records && records.length > 0 && (
        <ul className="list">
          {records.map((record) => (
            <li key={record.docHash}>
              <p>
                Fingerprint <code>{record.docHash}</code>, issued {formatDate(record.issuedAt)}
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
      {records && records.length < total && (
        <button type="button" disabled={!!busy} onClick={more}>
          Show more ({total - records.length} left)
        </button>
      )}
    </section>
  );
}
