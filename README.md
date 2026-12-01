# Testamur

**Official sealed transcripts, made digital: only the receiving institution can open them, and anyone can check they're genuine.**

> **Status:** in development for the QoreChain *Build Before Q-Day* fest, on QoreChain testnet (`qorechain-diana`, EVM chain id 9800). This README describes the design. Setup steps, contract addresses and the live link are added as each part lands.

## Why

- **Fake degrees are common.** Nigeria's Federal Government said more than 22,700 Nigerians hold fake degree certificates from institutions in Benin Republic and Togo ([MySchoolGist](https://myschoolgist.com/news/fake-degrees-from-togo-and-benin/)), and it is considering assessment tests for holders of foreign degrees ([Nairametrics](https://nairametrics.com/2026/11/10/fg-moves-to-tackle-fake-foreign-degrees-considers-assessment-tests-for-holders/)).
- **The trusted process is slow.** An institution proves a transcript is genuine by sending it directly to the receiver.
- **Quantum makes it worse.** Transcripts stay sensitive for life, so copies harvested today could be read after Q-Day, and registrar signatures on PDFs could be forged.

## What it does

- **Accredit registrars.** An accrediting body approves registrars by signing with its pinned post-quantum key.
- **Publish a recipient card.** A receiving institution registers its ML-KEM-1024 encryption key on chain and publishes a recipient card bound to its account.
- **Issue a transcript.** The registrar seals the PDF to the institution's registered key in the browser, stores only the sealed file, and records the document's hash on chain with an ML-DSA-87 signature.
- **Open and verify.** The institution opens the transcript in its browser with its key file, and sees whether it is genuine, who issued it and when.
- **Check a copy.** Anyone can drop a PDF on the public checker: genuine, revoked or unknown. The file is hashed in the browser; nothing is uploaded.
- **Revoke.** The issuing registrar can revoke a transcript with a signature.

## How it works

### Post-quantum design

- **Encryption:** hybrid ML-KEM-1024 + X25519 with QoreSeal, sealed to the institution's on-chain key after its recipient card is checked against the chain. Only the holder of the key file can open it, now or after Q-Day.
- **Signatures:** accreditations, issues and revocations are ML-DSA-87 signatures from QoreX, checked on chain with QoreChain's `pqcVerify` precompile against keys `pqcKeyStatus` reports. Keys without proof of possession are refused.
- **What leaves the browser:** only ciphertext. Storage never sees a transcript in the clear.
- **Key files:** a key file holds only one encryption seed and stays on the institution's device. The web app never asks for a mnemonic.

### Architecture

| Part | What it is |
|---|---|
| `apps/contracts` | Hardhat 3 project from the `create-qorechain-dapp` hardhat template: `TranscriptRegistry` (accreditation, recipient cards, issuance records, revocation). |
| `apps/keys` | Command line each institution runs on its own machine: registers its post-quantum keys, signs its recipient card, and writes its key file. |
| `apps/web` | React app from the `create-qorechain-dapp` viem-wagmi template: registrar console, recipient inbox, public checker, accreditation and card pages. |
| Storage | A public store for sealed files only; the sealed file's hash is on chain. |

### How it's made

The two template folders are the unchanged output of QoreChain's `create-qorechain-dapp` (0.14.0), run from `apps/`, with our code added inside them:

```sh
npx create-qorechain-dapp@0.14.0 contracts --template hardhat --network testnet --package-manager pnpm --yes --no-install
npx create-qorechain-dapp@0.14.0 web --template viem-wagmi --network testnet --package-manager pnpm --yes --no-install
```

`--no-install` lets the pnpm workspace at the repository root install all three packages (`apps/contracts`, `apps/keys`, `apps/web`) with one lockfile. In `apps/web`, the template's demo screen (`src/App.tsx`) is replaced by the app's routes in `src/app/App.tsx`; QoreX still connects through the template's RainbowKit setup in `src/wagmi.ts`.

## Run locally

Requires Node.js 22 and pnpm 11.

```sh
pnpm install
pnpm test     # contract tests on Hardhat's simulated network, then the web unit tests
pnpm build
pnpm dev      # the web app on http://localhost:5173
```

## Key tool (receiving institutions)

QoreX can't register encryption keys, so each receiving institution runs the key tool once, on its own machine:

```sh
pnpm --filter keys start register --out ~/testamur-keys --index 0 --address <the qor1 address QoreX shows>
pnpm --filter keys start status <qor1… or 0x…>
```

- `register` reads the mnemonic from a hidden prompt and keeps it in memory only. It registers the account's ML-DSA-87 key if it has none, then its ML-KEM-1024 encryption key. It signs a recipient card, and writes `card.json` and `<address>.sealkey.json` to `--out`. If the mnemonic gives a different address from `--address`, it stops.
- The account needs a little testnet QOR for the two registration transactions.
- Then open the app's **Card** page with the same account in QoreX, and publish `card.json`. Registrars can seal to you from then on.
- `status` shows the account's registered encryption key and its published card.

## Testnet deployment

`TranscriptRegistry` is deployed on QoreChain testnet (`qorechain-diana`, EVM chain id 9800):

| | |
|---|---|
| Registry | `0x434B77BcadbC025b229259F41d42a01958191178` |
| Deployed in block | 11064955 (transaction `0x4edf27344df09c0b57b9efc4721e48d5d3784477fbc4cd99d5a42fb3f999798d`) |
| Accrediting body | `0x12dc9674212Db86EB4A3Ee9d6fF06d9Da914eF9b`; its ML-DSA-87 key is pinned at deployment |

The Ignition record is in `apps/contracts/ignition/deployments/chain-9800/`. `pnpm --filter contracts export:abi` writes the address, deployment block and ABI the web app uses to `apps/web/src/chain/generated/contracts.ts`.

To deploy your own copy:

1. Put a funded testnet account in `apps/contracts/.env` (see `.env.example`).
2. Write the accrediting body's address to a parameters file, for example `ignition/my-body.json` containing `{"Transcripts":{"body":"0x…"}}`. The body's account must already have a registered ML-DSA-87 key with proof of possession, or the deployment is refused.
3. From `apps/contracts`:

   ```sh
   pnpm window register   # once per account
   pnpm window open
   npx hardhat ignition deploy ignition/modules/Transcripts.ts --network qorechainTestnet \
     --parameters ignition/my-body.json --deployment-id my-testamur
   ```

## Built with

- QoreChain testnet, the QoreX wallet, the on-chain ML-KEM key registry, and the `pqcVerify` and `pqcKeyStatus` precompiles
- QoreSeal (`@qorechain/qoreseal`) for sealing and opening, and the pattern from QoreChain's official Build Before Q-Day [workshop 3](https://github.com/qorechain/build-before-qday/tree/main/workshop-3/01-qoreseal) (Apache-2.0)
- `create-qorechain-dapp` (hardhat and viem-wagmi templates)
- Solidity, Hardhat 3, viem, wagmi, RainbowKit, React, TypeScript and pnpm
- Bowline, our open-source helper library for QoreChain post-quantum approvals and sealing (repository link to follow)

## Roadmap

- [x] Contract, tests and testnet deployment
- [x] Key tool and recipient cards
- [x] Registrar console, inbox, public checker and revocation
- [ ] Public deployment and demo video

## License

MIT. See [LICENSE](LICENSE).
