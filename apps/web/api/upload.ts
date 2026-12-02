// Vercel's production runtime can't require() an ES module, and some of the upload handler's
// dependencies do. The build therefore bundles server/upload.ts and everything it imports into one
// ES module, server-dist/upload.js (scripts/bundleServer.mjs), and this route serves that bundle.
// Vercel calls Web-style routes through a default export with a `fetch` method; the handler itself
// answers every method, including the 405 for anything but POST.
import handler from "../server-dist/upload.js";

export default { fetch: (request: Request) => handler(request) };
