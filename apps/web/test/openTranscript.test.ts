import { signRecipientCard, type RecipientCard } from "@qorechain/qoreseal";
import { deriveUnifiedAccount, generateMnemonic } from "@qorechain/sdk";
import { keysFromKeyFile, sealTo, type SealKeyFile } from "bowline/seal";
import { sealKeyFileFromMnemonic } from "bowline/seal/node";
import { beforeAll, describe, expect, it } from "vitest";
import { hexToBytes, stringToBytes, type Hex } from "viem";

import { openTranscript } from "../src/features/inbox/openTranscript.js";
import { MAX_PDF_BYTES, SEAL_PURPOSE, fileHash } from "../src/features/issue/issueText.js";
import { MAX_ENVELOPE_BYTES } from "../src/features/issue/uploadEnvelope.js";
import { REFUSALS, refusalFor } from "../src/ui/refusals.js";

const CHAIN = "qorechain-diana";
const MNEMONIC = generateMnemonic();
const b64 = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64");

/** Stands in for QoreChain REST: each account's registered ML-DSA-87 and ML-KEM-1024 keys. */
const chain = new Map<string, { pq: Uint8Array; kem: Uint8Array }>();
const fakeRest = (async (url: string) => {
  const m = url.match(/\/qorechain\/pqc\/v1\/(account|kem)\/([^/?]+)$/);
  const entry = m ? chain.get(decodeURIComponent(m[2])) : undefined;
  const json = (body: unknown) => ({ ok: true, status: 200, json: async () => body });
  if (!m) return { ok: false, status: 404, json: async () => ({}) };
  if (m[1] === "account") {
    return json(entry ? { found: true, account: { address: m[2], public_key: b64(entry.pq), algorithm_id: 1, key_type: "hybrid", possession_proven: true } } : { found: false, account: null });
  }
  return json(entry ? { found: true, key: { address: m[2], algorithm_id: 2, algorithm_name: "mlkem1024", public_key: b64(entry.kem), registered_height: "7" } } : { found: false, key: null });
}) as unknown as typeof fetch;

interface Institution {
  address: string;
  keyFile: SealKeyFile;
  card: RecipientCard;
}

async function institution(index: number): Promise<Institution> {
  const account = await deriveUnifiedAccount(MNEMONIC, index);
  const keyFile = sealKeyFileFromMnemonic({ mnemonic: MNEMONIC, address: account.cosmos, chainId: CHAIN, index });
  const keys = keysFromKeyFile(keyFile);
  const card = signRecipientCard({
    chainId: CHAIN,
    address: account.cosmos,
    keys,
    classicalKey: { type: "eth_secp256k1", privateKey: hexToBytes(account.privateKey as Hex), publicKey: hexToBytes(account.publicKey as Hex) },
    pqKey: { secretKey: account.pqc.secretKey },
  });
  chain.set(account.cosmos, { pq: account.pqc.publicKey, kem: keys.mlkemPublicKey });
  return { address: account.cosmos, keyFile, card };
}

const pdf = stringToBytes("%PDF-1.4\n% DEMO DATA: synthetic transcript for tests\n");
let university: Institution;
let other: Institution;
let envelope: Uint8Array;
let record: { docHash: Hex; storageURI: string; envelopeHash: Hex };

const serve = (bytes: Uint8Array) => async () => bytes;
const refusal = (promise: Promise<unknown>) => promise.then(() => "opened", refusalFor);

beforeAll(async () => {
  university = await institution(0);
  other = await institution(1);
  envelope = await sealTo({
    rest: "http://rest.test",
    fetch: fakeRest,
    chainId: CHAIN,
    purpose: SEAL_PURPOSE,
    recipients: [{ address: university.address, card: university.card }],
    plaintext: pdf,
    maxBytes: MAX_PDF_BYTES,
  });
  record = { docHash: fileHash(pdf), storageURI: "https://teststore.public.blob.vercel-storage.com/sealed/test.qseal", envelopeHash: fileHash(envelope) };
}, 60_000);

describe("openTranscript", () => {
  it("opens a transcript sealed to the institution's key and checks both fingerprints", async () => {
    expect(envelope.length).toBe(56 + 1664 + pdf.length);
    expect(await openTranscript(record, university.keyFile, serve(envelope))).toEqual(pdf);
  });

  it("refuses a sealed file that isn't the one recorded, even one that opens", async () => {
    const resealed = await sealTo({
      rest: "http://rest.test",
      fetch: fakeRest,
      chainId: CHAIN,
      purpose: SEAL_PURPOSE,
      recipients: [{ address: university.address, card: university.card }],
      plaintext: pdf,
      maxBytes: MAX_PDF_BYTES,
    });
    expect(fileHash(resealed)).not.toBe(record.envelopeHash);
    expect(await refusal(openTranscript(record, university.keyFile, serve(resealed)))).toBe(REFUSALS.notForYou);
  });

  it("refuses a changed sealed file even when its new hash is the one recorded", async () => {
    const changed = envelope.slice();
    changed[changed.length - 20] ^= 1;
    const forged = { ...record, envelopeHash: fileHash(changed) };
    expect(await refusal(openTranscript(forged, university.keyFile, serve(changed)))).toBe(REFUSALS.notForYou);
  });

  it("refuses a PDF that doesn't match the recorded document hash", async () => {
    const otherDoc = { ...record, docHash: fileHash(stringToBytes("a tampered transcript")) };
    expect(await refusal(openTranscript(otherDoc, university.keyFile, serve(envelope)))).toBe(REFUSALS.notForYou);
  });

  it("refuses another institution's key file", async () => {
    expect(await refusal(openTranscript(record, other.keyFile, serve(envelope)))).toBe(REFUSALS.notForYou);
  });

  it("refuses an envelope sealed for another app", async () => {
    const elsewhere = await sealTo({
      rest: "http://rest.test",
      fetch: fakeRest,
      chainId: CHAIN,
      purpose: "another-app/v1",
      recipients: [{ address: university.address, card: university.card }],
      plaintext: pdf,
      maxBytes: MAX_PDF_BYTES,
    });
    const sealedElsewhere = { ...record, envelopeHash: fileHash(elsewhere) };
    expect(await refusal(openTranscript(sealedElsewhere, university.keyFile, serve(elsewhere)))).toBe(REFUSALS.notForYou);
  });

  it("refuses an old card after the institution registers a new key", async () => {
    const rotated = sealKeyFileFromMnemonic({ mnemonic: MNEMONIC, address: university.address, chainId: CHAIN, index: 7 });
    const before = chain.get(university.address)!;
    chain.set(university.address, { ...before, kem: keysFromKeyFile(rotated).mlkemPublicKey });
    try {
      const sealing = sealTo({
        rest: "http://rest.test",
        fetch: fakeRest,
        chainId: CHAIN,
        purpose: SEAL_PURPOSE,
        recipients: [{ address: university.address, card: university.card }],
        plaintext: pdf,
        maxBytes: MAX_PDF_BYTES,
      });
      expect(await refusal(sealing)).toBe(REFUSALS.cardMismatch);
    } finally {
      chain.set(university.address, before);
    }
  });

  it("refuses an envelope whose contents are over 5 MB from its header, without decrypting it", async () => {
    const plaintext = new Uint8Array(MAX_PDF_BYTES + 1000);
    const oversized = await sealTo({
      rest: "http://rest.test",
      fetch: fakeRest,
      chainId: CHAIN,
      purpose: SEAL_PURPOSE,
      recipients: [{ address: university.address, card: university.card }],
      plaintext,
      maxBytes: MAX_PDF_BYTES + 2000,
    });
    const recorded = { docHash: fileHash(plaintext), storageURI: record.storageURI, envelopeHash: fileHash(oversized) };
    expect(await refusal(openTranscript(recorded, university.keyFile, serve(oversized)))).toMatch(/larger than the 5242880-byte limit/);
  }, 30_000);

  it("allows envelopes up to a sealed 5 MB transcript", () => {
    expect(MAX_ENVELOPE_BYTES).toBe(5_244_600);
  });
});
