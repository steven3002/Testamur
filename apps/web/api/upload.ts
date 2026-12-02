// Vercel's production runtime can't require() an ES module, and some of the upload handler's
// dependencies do. The build therefore bundles server/upload.ts and everything it imports into one
// ES module, server-dist/upload.js (scripts/bundleServer.mjs), and this route serves that bundle.
export { default } from "../server-dist/upload.js";
