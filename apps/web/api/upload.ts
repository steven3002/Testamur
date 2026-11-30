/**
 * Issues client-upload tokens for the public sealed-file store.
 * Implemented with the registrar console; until then every request is refused.
 */
export default async function handler(_request: Request): Promise<Response> {
  return Response.json({ error: "Uploads are not enabled yet." }, { status: 501 });
}
