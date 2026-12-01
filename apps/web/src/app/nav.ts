export interface NavItem {
  to: string;
  label: string;
}

export interface NavGroup {
  name: string;
  items: NavItem[];
}

/** Public pages: no wallet needed. */
export const PUBLIC_LINKS: NavItem[] = [
  { to: "/", label: "Check" },
  { to: "/#how-it-works", label: "How it works" },
];

/** Role pages, grouped by who uses them. Public visitors see two plain links; the rest sit under "Workspaces". */
export const WORKSPACES: NavGroup[] = [
  {
    name: "Registrars",
    items: [
      { to: "/issue", label: "Issue a transcript" },
      { to: "/revoke", label: "Revoke a transcript" },
    ],
  },
  {
    name: "Receiving institutions",
    items: [
      { to: "/inbox", label: "Inbox" },
      { to: "/card", label: "Publish your card" },
    ],
  },
  { name: "Accrediting body", items: [{ to: "/accredit", label: "Accredit or withdraw" }] },
];

export const WORKSPACE_PATHS = WORKSPACES.flatMap((group) => group.items.map((item) => item.to));
