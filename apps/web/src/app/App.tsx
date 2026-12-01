import { BrowserRouter, Route, Routes } from "react-router-dom";

import { AccreditPage } from "../features/accredit/AccreditPage.js";
import { PublishCard } from "../features/cards/PublishCard.js";
import { CheckerPage } from "../features/checker/CheckerPage.js";
import { InboxPage } from "../features/inbox/InboxPage.js";
import { RegistrarConsole } from "../features/issue/RegistrarConsole.js";
import { RevokePage } from "../features/revoke/RevokePage.js";
import { Notice } from "../ui/Notice.js";
import { Layout } from "./Layout.js";

export function App() {
  return (
    <BrowserRouter>
      <Layout>
        <Routes>
          <Route path="/" element={<CheckerPage />} />
          <Route path="/issue" element={<RegistrarConsole />} />
          <Route path="/inbox" element={<InboxPage />} />
          <Route path="/card" element={<PublishCard />} />
          <Route path="/accredit" element={<AccreditPage />} />
          <Route path="/revoke" element={<RevokePage />} />
          <Route path="*" element={<Notice tone="warn">This page doesn't exist.</Notice>} />
        </Routes>
      </Layout>
    </BrowserRouter>
  );
}
