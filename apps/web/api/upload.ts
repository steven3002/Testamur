import { qorechainTestnet } from "@qorechain/evm";
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { createPublicClient, http } from "viem";

import { REGISTRY_ABI, REGISTRY_ADDRESS } from "../src/chain/generated/contracts.js";
import { MAX_ENVELOPE_BYTES, decodeAuthorisation, envelopePathname, type UploadAuthorisation } from "../src/features/issue/uploadEnvelope.js";
import { refusalFor } from "../src/ui/refusals.js";

/** An approval is under 1 KB; anything much larger is not one. */
const MAX_REQUEST_BYTES = 32 * 1024;

const client = createPublicClient({ chain: qorechainTestnet, transport: http() });

/**
 * Refuses unless the registry would record this issue: the caller must be an accredited registrar
 * with a valid post-quantum signature over the issue text, for a new document and a recipient
 * with a published card. The check is a read-only call; nothing is sent.
 */
async function authorise(auth: UploadAuthorisation): Promise<void> {
  if (!REGISTRY_ADDRESS) throw new Error("The registry isn't deployed yet.");
  await client.simulateContract({
    address: REGISTRY_ADDRESS,
    abi: REGISTRY_ABI,
    functionName: "issue",
    args: [auth.docHash, auth.recipient, "", auth.envelopeHash, auth.nonce, auth.deadline, auth.signature],
    account: auth.registrar,
  });
}

/** Issues client-upload tokens for the public sealed-file store (Vercel Blob). */
export default async function handler(request: Request): Promise<Response> {
  if (request.method !== "POST") return Response.json({ error: "Use POST." }, { status: 405 });
  const refuse = (error: string, status: number) => Response.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
  try {
    if (Number(request.headers.get("content-length") ?? 0) > MAX_REQUEST_BYTES) return refuse("The request is too large.", 413);
    const raw = await request.text();
    if (raw.length > MAX_REQUEST_BYTES) return refuse("The request is too large.", 413);
    const body = JSON.parse(raw) as HandleUploadBody;
    const result = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        const auth = decodeAuthorisation(clientPayload);
        if (pathname !== envelopePathname(auth.docHash)) throw new Error("The file name doesn't match the transcript.");
        await authorise(auth);
        return {
          allowedContentTypes: ["application/octet-stream"],
          maximumSizeInBytes: MAX_ENVELOPE_BYTES,
          addRandomSuffix: true,
        };
      },
    });
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return refuse(refusalFor(error).slice(0, 300), 400);
  }
}
