import { BrowserRouter, Route, Routes } from "react-router-dom";

import { Layout } from "./Layout.js";

export function App() {
  return (
    <BrowserRouter>
      <Layout>
        <Routes>
          <Route path="*" element={<p>Testamur is being set up.</p>} />
        </Routes>
      </Layout>
    </BrowserRouter>
  );
}
