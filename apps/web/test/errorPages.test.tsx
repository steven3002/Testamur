// @vitest-environment jsdom
import { act, createElement, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CrashPage, ErrorBoundary, NotFound } from "../src/app/ErrorPages.js";
import { useOnline } from "../src/app/Layout.js";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
});

const SECRET = "TypeError: secret internal detail at stack frame 42";
function Bomb({ explode }: { explode: boolean }): ReactNode {
  if (explode) throw new Error(SECRET);
  return createElement("p", null, "all fine");
}

describe("the crash page", () => {
  it("replaces a page that throws, says what still holds, and never shows the error", () => {
    act(() => root.render(createElement(ErrorBoundary, { resetKey: "/" }, createElement(Bomb, { explode: true }))));
    const text = host.textContent ?? "";
    expect(text).toContain("Something went wrong");
    expect(text).toContain("Anything already recorded on QoreChain is unaffected");
    expect(text).not.toContain("secret internal detail");
    expect(text).not.toContain("stack frame");
    const buttons = Array.from(host.querySelectorAll("button, a")).map((el) => el.textContent?.trim());
    expect(buttons).toContain("Reload");
    expect(buttons).toContain("Go to the home page");
    expect((host.querySelector('a[href="/"]') as HTMLAnchorElement).textContent).toBe("Go to the home page");
  });

  it("sends the details to the console only", () => {
    act(() => root.render(createElement(ErrorBoundary, { resetKey: "/" }, createElement(Bomb, { explode: true }))));
    expect(console.error).toHaveBeenCalled();
  });

  it("recovers when the person moves to another page", () => {
    act(() => root.render(createElement(ErrorBoundary, { resetKey: "/a" }, createElement(Bomb, { explode: true }))));
    expect(host.textContent).toContain("Something went wrong");
    act(() => root.render(createElement(ErrorBoundary, { resetKey: "/b" }, createElement(Bomb, { explode: false }))));
    expect(host.textContent).toContain("all fine");
  });

  it("reloads the page from its Reload button", () => {
    const reload = vi.fn();
    vi.stubGlobal("location", { ...window.location, reload });
    act(() => root.render(createElement(CrashPage)));
    act(() => void (Array.from(host.querySelectorAll("button")).find((b) => b.textContent?.includes("Reload")) as HTMLButtonElement).click());
    expect(reload).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });
});

describe("the not-found page", () => {
  it("keeps its sentence and offers the checker and the workspaces", () => {
    const html = renderToStaticMarkup(createElement(MemoryRouter, null, createElement(NotFound))).replace(/&#x27;/g, "'");
    expect(html).toContain("This page doesn't exist.");
    expect(html).toContain("Go to the checker");
    expect(html).toContain("Issue a transcript");
    expect(html).toContain("Accredit or withdraw");
  });
});

describe("the offline banner's signal", () => {
  function Probe() {
    return createElement("span", { id: "online" }, String(useOnline()));
  }
  it("follows the browser going offline and coming back", () => {
    act(() => root.render(createElement(Probe)));
    expect(host.textContent).toBe("true");
    act(() => void window.dispatchEvent(new Event("offline")));
    expect(host.textContent).toBe("false");
    act(() => void window.dispatchEvent(new Event("online")));
    expect(host.textContent).toBe("true");
  });
});
