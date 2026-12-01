/**
 * The frame shows at most one notice, the most important first, so the page never stacks warnings.
 * A notice that can't be acted on while the device is offline comes before one about the network.
 */
export type PageNoticeKind = "offline" | "wrong-network";

export interface PageNoticeInput {
  offline?: boolean;
  wrongNetwork?: boolean;
}

export const PAGE_NOTICE_TEXT: Record<PageNoticeKind, string> = {
  offline: "You're offline. Checks and records need a connection, so nothing here can be confirmed until you're back online.",
  "wrong-network":
    "Testamur runs on the QoreChain testnet only. Switch your wallet to the testnet (EVM chain 9800, qorechain-diana) and reload.",
};

export function pickPageNotice(input: PageNoticeInput): PageNoticeKind | undefined {
  if (input.offline) return "offline";
  if (input.wrongNetwork) return "wrong-network";
  return undefined;
}
