// Bundles the upload handler and everything it imports into one ES module, server-dist/upload.js.
// Some dependencies are CommonJS packages that require() ES-only packages. Hosts whose module
// loader can't require() an ES module, such as Vercel's production runtime, can still load the bundle.
import { writeFileSync } from "node:fs";
import { build } from "esbuild";

await build({
  entryPoints: ["server/upload.ts"],
  outfile: "server-dist/upload.js",
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node20",
  // Optional native speed-ups that `ws` loads only when they are installed.
  external: ["bufferutil", "utf-8-validate"],
  // Bundled CommonJS code calls require() for Node's built-in modules, so give it a real one.
  banner: {
    js: 'import { createRequire as __uploadCreateRequire } from "node:module"; const require = __uploadCreateRequire(import.meta.url);',
  },
  logLevel: "warning",
});

writeFileSync("server-dist/upload.d.ts", "declare const handler: (request: Request) => Promise<Response>;\nexport default handler;\n");
