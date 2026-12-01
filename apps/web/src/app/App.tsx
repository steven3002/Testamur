import { Suspense, lazy } from "react";
import { BrowserRouter, Route, Routes, useLocation } from "react-router-dom";

import { AccreditPage } from "../features/accredit/AccreditPage.js";
import { PublishCard } from "../features/cards/PublishCard.js";
import { InboxPage } from "../features/inbox/InboxPage.js";
import { RegistrarConsole } from "../features/issue/RegistrarConsole.js";
import { LandingPage } from "../features/landing/LandingPage.js";
import { RevokePage } from "../features/revoke/RevokePage.js";
import { ErrorBoundary, NotFound } from "./ErrorPages.js";
import { Layout } from "./Layout.js";

// The preview of every state is development-only. `import.meta.env.DEV` is false in a production build, so the
// import below is removed and the page never reaches the bundle.
const StatesPreview = import.meta.env.DEV ? lazy(() => import("../features/preview/StatesPreview.js").then((m) => ({ default: m.StatesPreview }))) : undefined;

function Pages() {
  const { pathname } = useLocation();
  return (
    <ErrorBoundary resetKey={pathname}>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/issue" element={<RegistrarConsole />} />
        <Route path="/inbox" element={<InboxPage />} />
        <Route path="/card" element={<PublishCard />} />
        <Route path="/accredit" element={<AccreditPage />} />
        <Route path="/revoke" element={<RevokePage />} />
        {StatesPreview && (
          <Route
            path="/dev/states"
            element={
              <Suspense fallback={null}>
                <StatesPreview />
              </Suspense>
            }
          />
        )}
        <Route path="*" element={<NotFound />} />
      </Routes>
    </ErrorBoundary>
  );
}

export function App() {
  return (
    // The outer boundary catches a crash in the page frame itself and stands alone, with plain links.
    <ErrorBoundary full>
      <BrowserRouter>
        <Layout>
          <Pages />
        </Layout>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
