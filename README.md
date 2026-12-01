# Testamur

**Official sealed transcripts, made digital: only the receiving institution can open them, and anyone can check they're genuine.**

> **Status:** built for the QoreChain *Build Before Q-Day* fest. The full flow runs end to end on QoreChain testnet (`qorechain-diana`, EVM chain id 9800): accreditation, encryption keys and cards, issuing, opening, checking and revoking. The public web deployment and the demo video are still to come.

## Why

- **Fake degrees are common.** Nigeria's Federal Government said more than 22,700 Nigerians hold fake degree certificates from institutions in Benin Republic and Togo ([MySchoolGist](https://myschoolgist.com/news/fake-degrees-from-togo-and-benin/)). It is also considering assessment tests for holders of foreign degrees ([Nairametrics](https://nairametrics.com/2026/11/10/fg-moves-to-tackle-fake-foreign-degrees-considers-assessment-tests-for-holders/)).
- **The trusted process is slow.** An institution proves a transcript is genuine by sending it directly to the receiver.
- **Quantum makes it worse.** Transcripts stay sensitive for life, so copies harvested today could be read after Q-Day, and registrar signatures on PDFs could be forged.

## What it does

- **Accredit registrars.** An accrediting body approves registrars by signing with its pinned post-quantum key, and can withdraw an accreditation the same way.
- **Publish a recipient card.** A receiving institution registers its ML-KEM-1024 encryption key on chain with the key tool, then publishes a recipient card bound to its account.
- **Issue a transcript.** The registrar seals the PDF to the institution's registered key in the browser, stores only the sealed file, and records the document's hash on chain with an ML-DSA-87 signature.
- **Open and verify.** The institution opens the transcript in its browser with its key file. It sees whether the transcript is genuine, who issued it and when, and can then download the PDF.
- **Check a copy.** Anyone can drop a PDF on the public checker and see whether it is genuine, revoked or unknown. The file is hashed in the browser; nothing is uploaded.
- **Revoke.** The issuing registrar can revoke a transcript with a signature.

## How it works

### The flow

1. **Accredit and withdraw.** The accrediting body signs `testamur-v1|accredit|9800|<registry>|<signer>|<registrar>|<nonce>|<deadline>` in QoreX. The registry checks the signature with QoreChain's `pqcVerify` precompile against the key it pinned when it was deployed. A `withdraw` text ends an accreditation: that registrar can no longer issue, transcripts already issued stay on record and show the withdrawal, and the registrar can still revoke them.
2. **Keys and card.** The receiving institution runs the key tool (below). It registers an ML-KEM-1024 key on chain, signs a recipient card with both of its signing keys, and writes a key file. The institution then publishes the card from the **Card** page. The registry stores the card's hash and emits the card.
3. **Issue.** In the registrar console, the registrar:
   - enters the institution's address. The app finds its card and checks it against the hash the registry stores;
   - drops the PDF (up to 5 MB). The app refuses a PDF that was already issued;
   - seals the PDF in the browser to the institution's registered key, with QoreSeal in hybrid mode;
   - signs `testamur-v1|issue|9800|<registry>|<signer>|<docHash>|<recipient>|<envelopeHash>|<nonce>|<deadline>`.

   The upload route hands out a storage token only if the registry would accept that signed issue. The sealed file is uploaded, and `issue(...)` records the document's hash, the sealed file's hash and its URL.
4. **Open.** In the inbox, the institution loads its key file. The app reads the registry's own list of transcripts issued to its address, a page at a time, and downloads a sealed file from the public store. It checks the file against the recorded `envelopeHash`, opens it in the browser, checks the PDF against the recorded `docHash`, and reads its status.
5. **Check and revoke.** Anyone can hash a PDF and look up its status. Only the issuing registrar can revoke, with a signed revoke text.

Every signed text names the app, the action, the chain, the registry's address, the signer, what is approved, a single-use nonce and a deadline. The deadline is 30 minutes after the newest block, and the registry refuses an expired approval or one valid for more than a day. So an approval can't be reused on another deployment, by another account, or later.

### Post-quantum design

- **Encryption:** hybrid ML-KEM-1024 + X25519 with QoreSeal. Each transcript is sealed to the institution's ML-KEM-1024 key from QoreChain's key registry, after its recipient card is checked against the keys registered on chain. Only the holder of the key file can open it, now or after Q-Day. Envelopes are bound to the purpose `testamur/v1`, so they open only in Testamur.
- **Signatures:** accreditations, withdrawals, issues and revocations are ML-DSA-87 signatures, checked on chain by the `pqcVerify` precompile against the key `pqcKeyStatus` reports. Keys without proof of possession are refused, and each signer's nonces are single-use.
- **Answers it won't guess:** a status or inbox is shown only if the newest block is under ten minutes old, and every failure to reach QoreChain says the check couldn't be made. A transcript is downloaded only from the public Blob store over https, and the download stops at the size limit.
- **What the store and a harvester see:** only ciphertext. The store holds sealed files; the chain holds hashes, addresses and URLs. Someone who copies every sealed file today learns nothing about the transcripts inside without an institution's key file.
- **Key files:** a key file holds one encryption seed and stays on the institution's device. The web app never asks for a mnemonic.

### Architecture

| Part | What it is |
|---|---|
| `apps/contracts` | Hardhat 3 project from the `create-qorechain-dapp` hardhat template: `TranscriptRegistry` (accreditation, recipient cards, issuance records, revocation). |
| `apps/keys` | Command line each institution runs on its own machine: registers its post-quantum keys, signs its recipient card and writes its key file. |
| `apps/web` | React app from the `create-qorechain-dapp` viem-wagmi template: registrar console, inbox, public checker, accreditation, card and revoke pages, and the upload route `api/upload.ts` (a Vercel Function). |
| Storage | A public Vercel Blob store for sealed files only. The sealed file's hash is on chain. |

### How it's made

The two template folders are the unchanged output of QoreChain's `create-qorechain-dapp` (0.14.0), run from `apps/`, with our code added inside them:

```sh
npx create-qorechain-dapp@0.14.0 contracts --template hardhat --network testnet --package-manager pnpm --yes --no-install
npx create-qorechain-dapp@0.14.0 web --template viem-wagmi --network testnet --package-manager pnpm --yes --no-install
```

- `--no-install` lets the pnpm workspace at the repository root install all three packages (`apps/contracts`, `apps/keys`, `apps/web`) with one lockfile.
- In `apps/web`, the template's demo screen (`src/App.tsx`) is replaced by the app's routes in `src/app/App.tsx`. QoreX still connects through the template's RainbowKit setup in `src/wagmi.ts`.
- Commit `5111f6c` ("Add the create-qorechain-dapp hardhat and viem-wagmi templates") is the unmodified template output, so the template's structure can be compared with what was added.

## Run locally

Requires Node.js 22 and pnpm 11. Testamur uses [Bowline](#built-with), linked by local path until its public release. Place a Bowline checkout two folders above this repository (`../../pq-kit` from the repository root), with `pnpm install && pnpm build` run inside it.

```sh
pnpm install
pnpm test     # contract tests on Hardhat's simulated network, then the web unit tests
pnpm build    # compiles the contracts, type-checks the key tool and builds the web app into apps/web/dist
pnpm dev      # the web app on http://localhost:5173
```

The web app talks to the deployed testnet registry. Connect QoreX on the testnet to accredit, publish a card, issue or revoke; checking a PDF and opening the inbox need no wallet.

## Key tool (receiving institutions)

QoreX can't register encryption keys, so each receiving institution runs the key tool once, on its own machine:

```sh
pnpm --filter keys start register --out ~/testamur-keys --index 0 --address <the qor1 address QoreX shows>
pnpm --filter keys start status <qor1… or 0x…>
```

- `register` reads the mnemonic from a hidden prompt and keeps it in memory only. It registers the account's ML-DSA-87 key if it has none, then its ML-KEM-1024 encryption key. It signs a recipient card, and writes `card.json` and `<address>.sealkey.json` to `--out`. If the mnemonic gives a different address from `--address`, it stops.
- The account needs a little testnet QOR for the registration transactions.
- Then open the app's **Card** page with the same account in QoreX and publish `card.json`. Registrars can seal to you from then on.
- `status` shows the account's registered encryption key and its published card.

### Key files

- **What it holds:**
  - `kind`, `version`;
  - the account's `qor1` address and the chain id;
  - the key `index`;
  - one 32-byte encryption `seed`.

  It holds no mnemonic and no signing key. Testamur refuses a key file with any other field.
- **Where it lives:** on the institution's device only, saved with owner-only permissions (mode 600). The inbox reads it in the browser and never uploads it. Anyone holding it can open the transcripts sealed to that account, so keep it like a private key.
- **If it is lost:** run `register` again with the same mnemonic, `--index` and `--seal-index <the index it had>`, which defaults to `--index`. The tool derives the same seed again, so the same file comes back. Nothing new is sent when the key on chain already matches.
- **If it is exposed:** move the old key file somewhere safe (the tool won't overwrite a different key file), then run `register` with a new `--seal-index`, which registers a new encryption key, and publish the new `card.json`. New transcripts are sealed to the new key. Keep the old file to open transcripts sealed before the change.

## Testnet deployment

On QoreChain testnet (`qorechain-diana`, EVM chain id 9800):

| | 0x | qor1 |
|---|---|---|
| `TranscriptRegistry` | `0xE93521215aAcAB71edEf85B8232d7cC94a7F36d9` | `qor1ay6jzg264j4hrm00skuzxttue9987dkeje9ywd` |
| Accrediting body (its ML-DSA-87 key is pinned at deployment) | `0x12dc9674212Db86EB4A3Ee9d6fF06d9Da914eF9b` | `qor1ztwfvapp9kuxad9ra6wklurdnk53fmumttrl5s` |
| Demo registrar (accredited) | `0x228bFAE0323574366FAa65bbD4BC7f860B3488E8` | `qor1y29l4cpjx46rvma2vkaaf0rlsc9nfz8ga32el0` |
| Demo receiving institution (card published) | `0xc6f31E6F3012bfEb958Bfd509d08376bF9DEa6Fc` | `qor1cme3umesz2l7h9vtl4gf6zphd0uaafhuvl952q` |

- **Deployment:** block 11088395, transaction `0xd52daaafde21177c42d6dc33dfcbeacd05b5f1733e59d3f84a6b630e1c8e24fc`.
- **Accreditation:** transaction `0xcfc54a1593b6aa43deb445f69d962a0a17c1986bdb0b1426c8dc5db37293f51c`.
- **Demo issue:** transaction `0xe886c8a7e6546311eccd0c54fe768284b34a3a58815b1fb2a24da8a268749dae`, a 5,240,832-byte synthetic transcript sealed into a 5,242,552-byte file.
- **Demo revocation:** transaction `0xee67fb0e4a93c5d7928037cdb4ca139135ee2d15f27603df07c01a1a5f34ee0d`.
- **Demo withdrawal:** a second demo registrar issued a transcript and was then withdrawn: transaction `0x0e48b686a1933e646f11fc05ddfc6db5f7be19ad9256f7a6156d8b76297e4265`.

The demo accounts are throwaway testnet accounts, and the demo transcripts are synthetic and marked as demo data.

**Earlier deployment, superseded.** The first registry, at `0x434B77BcadbC025b229259F41d42a01958191178` (block 11064955), was replaced after a security review: it had no way to withdraw an accreditation, its approvals had no deadline or signer, and its inbox needed an event scan. Don't use it. Its record is kept in `apps/contracts/ignition/deployments/chain-9800-v1/`.

### Where the ABIs are

- **Ignition record:** `apps/contracts/ignition/deployments/chain-9800/`.
- **For the web app:** `pnpm --filter contracts export:abi` writes the registry's address, deployment block and ABI to `apps/web/src/chain/generated/contracts.ts`, which the web app and the key tool read.

### Deploy your own copy

1. Put a funded testnet account in `apps/contracts/.env` (see `.env.example`).
2. Write the accrediting body's address to a parameters file, for example `apps/contracts/ignition/my-body.json` containing `{"Transcripts":{"body":"0x…"}}`. The body's account must already have a registered ML-DSA-87 key with proof of possession, or the deployment is refused.
3. In your own copy of the repository, move `apps/contracts/ignition/deployments/chain-9800/` away, so the export reads your deployment (`pnpm export:abi` reads that folder). Then, from `apps/contracts`:

   ```sh
   pnpm window register   # once per account
   pnpm window open
   npx hardhat ignition deploy ignition/modules/Transcripts.ts --network qorechainTestnet --parameters ignition/my-body.json
   pnpm export:abi
   ```

## Tests

`pnpm test` runs both suites.

- **Contracts:** 30 tests of our own (plus the template's 2 `Counter` tests), run with `pnpm --filter contracts test`. Bowline's precompile mocks stand in on Hardhat's simulated network. They cover:
  - the shared text vectors, built both in TypeScript and in Solidity;
  - the pinned key of the accrediting body, and a deployment refused without proof of possession;
  - accreditation and withdrawal, forged or re-keyed approvals, and re-accreditation;
  - deadlines: expired approvals, approvals valid for too long, and approvals that name another signer or another deployment;
  - cards, size limits, the recorded card block, and the paged per-recipient list;
  - issuing by accredited registrars only, duplicates and changed envelopes;
  - replayed nonces, revocation by the issuer only (even after a withdrawal), and unknown documents;
  - a fail-closed test: with no precompile, the registry reverts instead of accepting.
- **Web:** 162 tests, run with `pnpm --filter web test`. They cover:
  - the signed texts against the same vectors;
  - every refusal message, and what is said when QoreChain can't be reached;
  - the upload route (what it authorises, what it refuses, and that it fails closed), and the security headers;
  - storage addresses, the bounded download, stale-chain refusal, the paged inbox and how a withdrawn registrar is shown;
  - opening real sealed files with throwaway keys: a round trip, a changed or substituted sealed file, a PDF that doesn't match, another institution's key file, an envelope from another app, and an old card after a key rotation;
  - the interface: every colour pair against WCAG 2.2 AA; each kind of verdict (genuine, revoked, not on record, needs attention, couldn't check, couldn't fetch, can't open) and that a failed read is never shown as genuine or not genuine; the demo files' fingerprints; the steps, the confirmation dialog's focus handling, the crash page and the offline signal; and that a production build leaves out the development-only page showing every state.

## Known limits

- **Testnet only.** Testamur runs on `qorechain-diana`, never mainnet.
- **The key tool is required.** QoreX refuses dApp-started encryption-key messages, so encryption keys are registered with the key tool, not in the browser.
- **The accrediting body's key is pinned.** If that key is lost or replaced, the registry can no longer accredit or withdraw anyone: deploy a new registry.
- **5 MB per transcript.** A sealed file adds 1,720 bytes for one recipient.
- **One recipient per transcript.** A second recipient, such as the student's own copy, isn't built.
- **The upload needs a Vercel Blob store.** `api/upload.ts` needs a public store and its `BLOB_READ_WRITE_TOKEN`. The live web deployment isn't up yet.
- **Wallet testing so far.** End-to-end runs so far used scripted testnet accounts that sign the same texts that QoreX signs in the app.
- **Registrars are trusted not to flood.** An accredited registrar can add transcripts to an institution's inbox and upload sealed files up to 5 MB each. The inbox is paged, and the accrediting body can withdraw a registrar; limits on the store are set in Vercel.

## Built with

- **QoreChain:** testnet, the QoreX wallet, the on-chain ML-KEM key registry, and the `pqcVerify` and `pqcKeyStatus` precompiles.
- **QoreSeal** (`@qorechain/qoreseal`, Apache-2.0) for sealing and opening, and the pattern from QoreChain's official Build Before Q-Day [workshop 3](https://github.com/qorechain/build-before-qday/tree/main/workshop-3/01-qoreseal) (Apache-2.0).
- **`create-qorechain-dapp`** (hardhat and viem-wagmi templates), plus `@qorechain/sdk`, `@qorechain/evm` and `@qorechain/qorex-rainbowkit`.
- **Bowline**, our open-source helper library for QoreChain post-quantum approvals (`PQApproval`, `PQText`, `signText`) and sealing (`registerSealKey`, `findCard`, `sealTo`, `openWithKeyFile`). Repository link to follow.
- **Other libraries:** Solidity, Hardhat 3, viem, wagmi, RainbowKit, React, React Router, `@vercel/blob`, `@cosmjs/stargate`, Tailwind CSS, Lucide, Fontsource, Vitest, TypeScript and pnpm.

## Design and credits

Visual style inspired by designs on Dribbble.

- **Look:** warm off-white surfaces, near-black ink and a violet accent, with soft rounded cards and a pill navigation. Every text pair and every control boundary is checked against WCAG 2.2 AA, and `pnpm --filter web test` fails if a palette change breaks a ratio. Status colours keep one meaning each (genuine, checking, needs attention, not genuine, couldn't check) and always come with an icon and a word.
- **Styling:** [Tailwind CSS](https://tailwindcss.com) 3.4 (MIT) through PostCSS. Version 4 needs Safari 16.4, and the QoreX app supports iOS from 15.1.
- **Fonts**, self-hosted from Fontsource (latin subsets only, so the page makes no request to a font service):
  - [Barlow Condensed](https://github.com/jpt/barlow) (SIL Open Font License 1.1, The Barlow Project Authors) for headlines;
  - [Inter](https://github.com/rsms/inter) (SIL Open Font License 1.1, The Inter Project Authors) for the interface;
  - addresses and fingerprints use the device's own monospace font.
- **Icons:** [Lucide](https://lucide.dev) (ISC, with MIT for the icons derived from Feather).
- **The mark** and the verification and envelope drawings are our own.
- **Wallet:** the Connect button is RainbowKit's, drawn through its custom renderer; the wallet dialogs use its light theme with our accent.
- **Demo transcripts:** three synthetic PDFs (a genuine one, a revoked one, and the revoked one with one byte changed) ship in `apps/web/public/demo`, labelled as demo data. Each was checked against the registry: the checker always shows what the registry says, never a label.
- **Development only:** `pnpm dev` also serves `/dev/states`, which shows every state of the interface from fixtures. The production build leaves it out.

## Roadmap

- [x] Contract, tests and testnet deployment
- [x] Key tool and recipient cards
- [x] Registrar console, inbox, public checker and revocation
- [ ] Public deployment and demo video

## License

MIT. See [LICENSE](LICENSE).
