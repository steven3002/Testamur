/**
 * Sentences the new screens add. The refusals in `refusals.ts` keep their wording and are used as they are.
 */
export const MESSAGES = {
  notAPdf: "This isn't a PDF. Choose the transcript PDF you were given.",
  notOnRecord:
    "No transcript with this exact content was issued through Testamur. Even a one-byte change gives a different fingerprint. Ask the issuer to send it through Testamur.",
  couldNotCheck: "Couldn't reach QoreChain, so nothing was checked. Try again.",
  demoUnavailable: "The demo file couldn't be loaded. Check your connection and try again.",
  registryNotLive: "Checks start when the registry is live on QoreChain testnet.",
  privacy: "Your PDF never leaves this device. Only its fingerprint is looked up on QoreChain.",
} as const;
