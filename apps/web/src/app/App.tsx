import { BrowserRouter, Route, Routes } from "react-router-dom";

import { AccreditPage } from "../features/accredit/AccreditPage.js";
import { CheckerPage } from "../features/checker/CheckerPage.js";
import { RevokePage } from "../features/revoke/RevokePage.js";
import { Notice } from "../ui/Notice.js";
import { Layout } from "./Layout.js";

export function App() {
  return (
    <BrowserRouter>
      <Layout>
        <Routes>
          <Route path="/" element={<CheckerPage />} />
          <Route path="/accredit" element={<AccreditPage />} />
          <Route path="/revoke" element={<RevokePage />} />
          <Route path="*" element={<Notice tone="warn">This page doesn't exist.</Notice>} />
        </Routes>
      </Layout>
    </BrowserRouter>
  );
}
