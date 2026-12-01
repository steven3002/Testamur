import type { ReactNode } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";

import { AccreditPage } from "../features/accredit/AccreditPage.js";
import { PublishCard } from "../features/cards/PublishCard.js";
import { CheckerPage } from "../features/checker/CheckerPage.js";
import { InboxPage } from "../features/inbox/InboxPage.js";
import { RegistrarConsole } from "../features/issue/RegistrarConsole.js";
import { RevokePage } from "../features/revoke/RevokePage.js";
import { Notice } from "../ui/Notice.js";
import { Layout } from "./Layout.js";

/** Pages not yet rebuilt keep the narrow single-column frame. */
function Narrow({ children }: { children: ReactNode }) {
  return <div className="frame-narrow main py-8">{children}</div>;
}

export function App() {
  return (
    <BrowserRouter>
      <Layout>
        <Routes>
          <Route path="/" element={<Narrow><CheckerPage /></Narrow>} />
          <Route path="/issue" element={<Narrow><RegistrarConsole /></Narrow>} />
          <Route path="/inbox" element={<Narrow><InboxPage /></Narrow>} />
          <Route path="/card" element={<Narrow><PublishCard /></Narrow>} />
          <Route path="/accredit" element={<Narrow><AccreditPage /></Narrow>} />
          <Route path="/revoke" element={<Narrow><RevokePage /></Narrow>} />
          <Route path="*" element={<Narrow><Notice tone="warn">This page doesn't exist.</Notice></Narrow>} />
        </Routes>
      </Layout>
    </BrowserRouter>
  );
}
