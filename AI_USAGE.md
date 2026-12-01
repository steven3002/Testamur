# How AI was used

Testamur was built with an AI coding assistant working under the author's direction. The product itself uses no AI: nothing is sent to a model at runtime.

## What the assistant did

- **Scaffolding:** ran QoreChain's official `create-qorechain-dapp` templates, committed their output unchanged, and set up the pnpm workspace and the key tool package.
- **Code:** wrote the code in this repository:
  - the `TranscriptRegistry` contract and its Ignition module;
  - the scripts that check the precompiles and export the ABI;
  - the key tool;
  - the web app's pages, sealing and opening, refusal messages and the upload route.
- **Tests:** wrote the contract and web tests. It also broke each check on purpose to confirm that a test fails without it; one test that still passed was rewritten.
- **Fact-checking:** checked every fact the code relies on against source code, saved documentation or a recorded run. This covers QoreChain's REST and EVM endpoints, the precompiles, QoreSeal, Bowline, `@vercel/blob` and pnpm. It kept a ledger of what was confirmed and how.
- **Testnet runs:** ran the deployment and the end-to-end runs on testnet with throwaway script accounts, and recorded the transaction hashes, gas, sizes and times.
- **Docs:** drafted this file, the README and the pull-request descriptions.

- **Interface:** the owner recreated a reference design from Dribbble images with an AI tool, as a mood board. A later AI coding session built the interface from the project's own UI research in that style: the type pairing, palette, rounded cards and pill navigation come from the mood board, while the content, structure, flows and wording come from the research. The mood board's photos, copy and layout were not used, and the mood board itself is not in this repository.

## What people did

- Chose the problem, the product and its scope, and approved the architecture, the contract design and the post-quantum design before any code was written.
- Set the rules the assistant followed: no assumption without a source or a run, testnet only, no secrets printed or committed, and every change through a pull request.
- Own the GitHub repository; every change reached `main` through a pull request under the author's account.
- Own the steps that need a person: signing with QoreX, the Vercel deployment and its Blob store, the fest page, the cover image and the demo video.
