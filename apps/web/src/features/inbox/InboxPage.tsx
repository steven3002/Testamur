import { qorechainTestnet } from "@qorechain/evm";
import { evmAddress } from "bowline";
import { parseSealKeyFile, type SealKeyFile } from "bowline/seal";
import { Download, KeyRound, Lock, Mail, RotateCcw } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { Address, Hex } from "viem";
import { usePublicClient } from "wagmi";

import { LABEL_NOTE, demoLabel } from "../../chain/demoLabels.js";
import { REGISTRY_ADDRESS } from "../../chain/generated/contracts.js";
import { COSMOS_CHAIN_ID } from "../../chain/rest.js";
import { AddressFull } from "../../ui/AddressFull.js";
import { FileButton } from "../../ui/FileButton.js";
import { shortAddress } from "../../ui/format.js";
import { Notice } from "../../ui/Notice.js";
import { Page, RegistryGate } from "../../ui/Page.js";
import { formatDate, refusalFor } from "../../ui/refusals.js";
import { VerificationPath } from "../../ui/VerificationPath.js";
import { readStatus } from "../checker/CheckerPage.js";
import { INBOX_PAGE_SIZE, listInbox } from "./listInbox.js";
import { buildOpenVerdict, type OpenStage } from "./inboxModel.js";
import { downloadEnvelope, openTranscript, type IssuedRecord } from "./openTranscript.js";

interface Opened {
  docHash: Hex;
  stage: OpenStage;
  url?: string;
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

  const forget = () => {
    setKeyFile(undefined);
    setRecords(undefined);
    setOpened(undefined);
    setError(undefined);
    setTotal(0);
  };

  const load = async (file: File) => {
    setError(undefined);
    setRecords(undefined);
    setOpened(undefined);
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

  const retryList = async () => {
    if (!keyFile || !client || !REGISTRY_ADDRESS) return;
    setError(undefined);
    setBusy("Looking for transcripts sent to you…");
    try {
      const page = await listInbox(client, REGISTRY_ADDRESS, evmAddress(keyFile.address) as Address);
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
    let downloaded = false;
    setOpened({ docHash: record.docHash, stage: { stage: "downloading" } });
    try {
      const pdf = await openTranscript(record, keyFile, async (url) => {
        const bytes = await downloadEnvelope(url);
        downloaded = true;
        setOpened({ docHash: record.docHash, stage: { stage: "opening" } });
        return bytes;
      });
      try {
        const status = await readStatus(client, record.docHash);
        // The PDF is offered only for a transcript that is genuine, and it never leaves this page.
        const url = status.state === "genuine" ? URL.createObjectURL(new Blob([new Uint8Array(pdf)], { type: "application/pdf" })) : undefined;
        setOpened({ docHash: record.docHash, stage: { stage: "done", status }, url });
      } catch (e) {
        setOpened({ docHash: record.docHash, stage: { stage: "status-failed", message: refusalFor(e) } });
      }
    } catch (e) {
      const message = refusalFor(e);
      setOpened({ docHash: record.docHash, stage: downloaded ? { stage: "cant-open", message } : { stage: "fetch-failed", message } });
    }
  };

  const account = keyFile ? (evmAddress(keyFile.address) as Address) : undefined;

  return (
    <RegistryGate>
      <Page
        title="Inbox"
        intro="Load the key file the key tool wrote. It is read in this browser only and never uploaded. Transcripts are downloaded sealed and opened here, and each one is checked against the fingerprints the registrar recorded on QoreChain."
      >
        <div className="card">
          {!keyFile ? (
            <>
              <h2 className="flex items-center gap-3 !text-2xl !normal-case !tracking-normal sm:!text-3xl">
                <KeyRound className="h-6 w-6 text-violet-deep" aria-hidden="true" />
                Your transcripts need your key file
              </h2>
              <p className="mt-3 flex items-start gap-2 text-base text-ink">
                <Lock className="mt-1 h-4 w-4 shrink-0 text-violet-deep" aria-hidden="true" />
                Choose <code>&lt;address&gt;.sealkey.json</code>. It is read in this browser and never uploaded. Close the tab to forget it.
              </p>
              <div className="mt-4">
                <FileButton label="Choose your key file" accept="application/json,.json" variant="primary" onFile={(file) => void load(file)} />
              </div>
              <p className="help mt-4">
                No key file yet? <Link to="/card">Set up your institution</Link> first.
              </p>
            </>
          ) : (
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-genuine">
                  <KeyRound className="h-4 w-4" aria-hidden="true" />
                  Key file loaded · this tab only
                </p>
                <p className="mt-2 text-sm">{account && <AddressFull address={account} />}</p>
              </div>
              <button type="button" className="btn btn-quiet btn-sm" onClick={forget}>
                Forget the key file
              </button>
            </div>
          )}
          {busy && <Notice>{busy}</Notice>}
          {error && (
            <Notice tone="bad">
              {error}
              {keyFile && !records && (
                <>
                  {" "}
                  <button type="button" className="font-semibold text-violet-dark underline" onClick={() => void retryList()}>
                    Try again
                  </button>
                </>
              )}
            </Notice>
          )}
        </div>

        {records?.length === 0 && (
          <div className="card-tint">
            <p className="text-base font-semibold">Nothing has been sealed to you yet.</p>
            <p className="mt-2 text-sm">Registrars can find you by:</p>
            <p className="mt-2 text-sm">{account && <AddressFull address={account} copy />}</p>
            <p className="help mt-3">Checked at block {checkedBlock?.toString()}.</p>
          </div>
        )}

        {records && records.length > 0 && (
          <ul aria-label="Transcripts sealed to you" className="m-0 list-none space-y-4 p-0">
            {records.map((record) => {
              const isOpen = opened?.docHash === record.docHash;
              const verdict = isOpen ? buildOpenVerdict(opened.stage) : undefined;
              const label = demoLabel(record.issuer);
              return (
                <li key={record.docHash}>
                  <div className="card !p-4 sm:!p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex min-w-0 items-start gap-3">
                        <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-lavender text-violet-dark">
                          <Mail className="h-5 w-5" aria-hidden="true" />
                        </span>
                        <div className="min-w-0 text-sm">
                          <p className="font-semibold">Sealed to you</p>
                          <p className="text-muted">
                            From <span className="mono">{shortAddress(record.issuer)}</span>
                            {label && (
                              <>
                                {" "}
                                · {label} <span className="text-xs">({LABEL_NOTE})</span>
                              </>
                            )}
                          </p>
                          <p className="text-muted">Recorded {formatDate(record.issuedAt)}</p>
                        </div>
                      </div>
                      <button type="button" className="btn btn-primary btn-sm" disabled={!!busy || (isOpen && verdict?.kind === "checking")} onClick={() => void open(record)}>
                        {isOpen ? "Open again" : "Open"}
                      </button>
                    </div>
                  </div>
                  {verdict && (
                    <div className="mt-3">
                      <div className="sr-only" role={verdict.assertive ? "alert" : "status"}>
                        {verdict.kind === "checking" ? verdict.sentence : `${verdict.word}. ${verdict.sentence}`}
                      </div>
                      <VerificationPath verdict={verdict}>
                        {verdict.kind !== "checking" && (
                          <div className="mt-6 flex flex-wrap gap-2">
                            {(verdict.kind === "couldnt-fetch" || verdict.kind === "couldnt-check") && (
                              <button type="button" className="btn btn-primary btn-sm" onClick={() => void open(record)}>
                                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                                Try again
                              </button>
                            )}
                            {opened?.url && verdict.kind === "genuine" && (
                              <a href={opened?.url} download={`transcript-${record.docHash.slice(2, 10)}.pdf`} className="btn btn-ink btn-sm no-underline">
                                <Download className="h-4 w-4" aria-hidden="true" />
                                Download PDF
                              </a>
                            )}
                            <button type="button" className="btn btn-quiet btn-sm" onClick={() => setOpened(undefined)}>
                              Close
                            </button>
                          </div>
                        )}
                        {opened?.url && verdict.kind === "genuine" && <p className="help mt-3">The PDF stays on this page. It is not uploaded.</p>}
                      </VerificationPath>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {records && records.length < total && (
          <button type="button" className="btn btn-quiet" disabled={!!busy} onClick={() => void more()}>
            Show more ({total - records.length} left)
          </button>
        )}
      </Page>
    </RegistryGate>
  );
}
