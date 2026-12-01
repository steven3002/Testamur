import { describe, expect, it } from "vitest";

import { PAGE_NOTICE_TEXT, pickPageNotice } from "../src/ui/pageNotice.js";

describe("one page notice at a time", () => {
  it("shows nothing when all is well", () => {
    expect(pickPageNotice({})).toBeUndefined();
  });
  it("shows the wrong-network notice on its own", () => {
    expect(pickPageNotice({ wrongNetwork: true })).toBe("wrong-network");
  });
  it("puts being offline ahead of the wrong network", () => {
    expect(pickPageNotice({ offline: true, wrongNetwork: true })).toBe("offline");
  });
  it("keeps the wrong-network wording", () => {
    expect(PAGE_NOTICE_TEXT["wrong-network"]).toBe(
      "Testamur runs on the QoreChain testnet only. Switch your wallet to the testnet (EVM chain 9800, qorechain-diana) and reload.",
    );
  });
});
