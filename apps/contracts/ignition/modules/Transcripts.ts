import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

/** The accrediting body of the public testnet deployment; override with `--parameters`. */
const TESTNET_BODY = "0x12dc9674212Db86EB4A3Ee9d6fF06d9Da914eF9b";

export default buildModule("Transcripts", (m) => {
  const body = m.getParameter("body", TESTNET_BODY);
  const registry = m.contract("TranscriptRegistry", [body]);
  return { registry };
});
