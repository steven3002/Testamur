/**
 * The demo PDFs shipped in `public/demo`. They are synthetic (each says so on its page) and each was checked
 * against the registry on 1 December 2026: the genuine one is recorded and not revoked, the revoked one is
 * recorded and revoked, and the tampered one is the revoked one with a single byte changed, so it is not
 * on record. What the checker shows always comes from the registry, never from these labels.
 *
 * The files are served as `.dat` because, in the Chrome used for testing, a page's own request for a URL
 * containing `.pdf` came back empty (HTTP 204) while the same request for a `.dat` name worked. The name
 * the file is given in the browser, and when saved, still ends in `.pdf`.
 */
export interface DemoFile {
  id: "genuine" | "tampered" | "revoked";
  label: string;
  fileName: string;
  url: string;
}

export const DEMOS: DemoFile[] = [
  { id: "genuine", label: "Genuine demo", fileName: "demo-genuine.pdf", url: "/demo/demo-genuine.dat" },
  { id: "tampered", label: "Tampered copy", fileName: "demo-tampered.pdf", url: "/demo/demo-tampered.dat" },
  { id: "revoked", label: "Revoked demo", fileName: "demo-revoked.pdf", url: "/demo/demo-revoked.dat" },
];
