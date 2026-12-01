import type { ReactNode } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";

import { AccreditPage } from "../features/accredit/AccreditPage.js";
import { PublishCard } from "../features/cards/PublishCard.js";
import { LandingPage } from "../features/landing/LandingPage.js";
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
          <Route path="/" element={<LandingPage />} />
          <Route path="/issue" element={<RegistrarConsole />} />
          <Route path="/inbox" element={<InboxPage />} />
          <Route path="/card" element={<PublishCard />} />
          <Route path="/accredit" element={<AccreditPage />} />
          <Route path="/revoke" element={<RevokePage />} />
          <Route path="*" element={<Narrow><Notice tone="warn">This page doesn't exist.</Notice></Narrow>} />
        </Routes>
      </Layout>
    </BrowserRouter>
  );
}
