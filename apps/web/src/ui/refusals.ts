import { classifyEvmWindowRejection } from "@qorechain/evm";
import { QorexError } from "bowline";
import { isQoreSealError, type QoreSealError } from "bowline/seal";
import { BaseError, ContractFunctionRevertedError, HttpRequestError, LimitExceededRpcError, TimeoutError } from "viem";

/** Flow section 5: the messages people see when something is refused. */
export const REFUSALS = {
  noCard: "This institution hasn't published its encryption card yet.",
  cardMismatch: "This institution's card doesn't match its registered keys. It must publish a new card.",
  notAccredited: "This registrar isn't accredited, so the transcript wasn't recorded.",
  alreadyIssued: "This exact PDF has already been issued.",
  tooBig: "Transcripts can be up to 5 MB.",
  notForYou: "This file was changed or isn't for you.",
} as const;

/** Messages for when an answer couldn't be had, so a failed check is never mistaken for a result. */
export const COULD_NOT_CHECK = "We couldn't reach QoreChain, so this couldn't be checked. Try again in a moment.";
export const CARD_UNREAD = "This institution's card couldn't be read from QoreChain just now. Try again in a moment.";

/** Shown when the registrar's accreditation was withdrawn after a transcript was issued. */
export function withdrawnMessage(issuedAt: Date, withdrawnAt: Date): string {
  return `Issued on ${formatDate(issuedAt)}, but the accrediting body withdrew this registrar's accreditation on ${formatDate(withdrawnAt)}. Check with the accrediting body before relying on it.`;
}

export function revokedMessage(revokedAt: Date): string {
  return `This transcript was revoked by its issuer on ${formatDate(revokedAt)}.`;
}

export function formatDate(date: Date): string {
  return date.toLocaleString("en-GB", { dateStyle: "long", timeStyle: "short", timeZone: "UTC" }) + " UTC";
}

const CONTRACT_ERRORS: Record<string, string> = {
  NoCard: REFUSALS.noCard,
  NotAccredited: REFUSALS.notAccredited,
  DocExists: REFUSALS.alreadyIssued,
  NotBody: "Only the accrediting body can accredit registrars, signing with the key the registry pinned.",
  NotIssuer: "Only the registrar who issued this transcript can revoke it.",
  UnknownDoc: "No transcript with this fingerprint is on record.",
  AlreadyRevoked: "This transcript has already been revoked.",
  Expired: "This approval has expired. Please sign again.",
  DeadlineTooFar: "This approval's deadline is too far away. Please sign again.",
  UriTooLong: "The storage address for this sealed file is too long.",
  CardTooLarge: "This card is too large to publish.",
  NonceUsed: "This signature was already used. Please sign again.",
  BadSignature: "The post-quantum signature doesn't match this account's registered key or the text. Please sign again.",
  BadSignatureLength: "The post-quantum signature has the wrong length. Please sign again in QoreX.",
  KeyNotRegistered: "This account has no registered post-quantum key. Send one transaction from QoreX first.",
  UnsupportedAlgorithm: "This account's post-quantum key isn't ML-DSA-87, so it can't approve here.",
  PossessionNotProven: "This account's post-quantum key was registered without proof of possession, so it can't approve here.",
  PrecompileInactive: "QoreChain's post-quantum signature check isn't available on this network, so nothing was recorded.",
  PrecompileCallFailed: "QoreChain's post-quantum signature check failed, so nothing was recorded.",
  ReservedPrefix: "This text can't be signed: it starts with a reserved prefix.",
};

const WINDOW_REMEDY: Record<string, string> = {
  "no-pqc-key": "This account has no registered post-quantum key. Send one transaction from QoreX first.",
  "no-window": "QoreX didn't open an EVM window for this transaction. Approve it again in QoreX.",
  exhausted: "This account's EVM window has run out. Approve the transaction again so QoreX opens a new one.",
  invalid: "The chain refused the EVM window for this transaction.",
};

/** The registry error name inside a viem error, if the registry reverted. */
export function revertName(error: unknown): string | undefined {
  if (!(error instanceof BaseError)) return undefined;
  const reverted = error.walk((e) => e instanceof ContractFunctionRevertedError);
  return reverted instanceof ContractFunctionRevertedError ? reverted.data?.errorName : undefined;
}

/** A plain-English sentence for any error the app can meet while reading, signing or sending. */
export function refusalFor(error: unknown): string {
  const name = revertName(error);
  if (name && CONTRACT_ERRORS[name]) return CONTRACT_ERRORS[name];
  if (isQoreSealError(error)) return sealRefusal(error);
  if (error instanceof QorexError) return error.message;
  if (isUnreachable(error)) return COULD_NOT_CHECK;
  const rejection = classifyEvmWindowRejection(error);
  if (rejection) return WINDOW_REMEDY[rejection];
  if (isUserRejection(error)) return "You declined the request in your wallet.";
  if (error instanceof BaseError) return error.shortMessage;
  return error instanceof Error ? error.message : String(error);
}

/** Sealing, opening and card errors from Bowline's seal module. */
function sealRefusal(error: QoreSealError): string {
  switch (error.code) {
    case "CARD_INVALID": {
      const reason = error.details?.reason;
      if (reason === "not-published") return REFUSALS.noCard;
      // The registry stores the card's hash but its event wasn't found: the read failed, not the card.
      return reason === "not-found" ? CARD_UNREAD : REFUSALS.cardMismatch;
    }
    case "KEM_KEY_NOT_REGISTERED":
      return REFUSALS.noCard;
    case "NETWORK_UNAVAILABLE":
    case "KEM_REGISTRY_UNAVAILABLE":
      return COULD_NOT_CHECK;
    case "NOT_A_RECIPIENT":
    case "DECRYPTION_FAILED":
    case "MALFORMED_ENVELOPE":
    case "UNSUPPORTED_VERSION":
      return REFUSALS.notForYou;
    default:
      return error.message;
  }
}

/** A network failure, timeout or rate limit, in viem or in the browser's own fetch. */
function isUnreachable(error: unknown): boolean {
  if (error instanceof TypeError && /fetch|network/i.test(error.message)) return true;
  if (!(error instanceof BaseError)) return false;
  return error.walk((e) => e instanceof HttpRequestError || e instanceof TimeoutError || e instanceof LimitExceededRpcError) !== null;
}

function isUserRejection(error: unknown): boolean {
  return error instanceof BaseError && error.walk((e) => (e as { code?: number }).code === 4001) !== null;
}
