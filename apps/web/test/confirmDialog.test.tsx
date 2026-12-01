// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ConfirmDialog } from "../src/ui/ConfirmDialog.js";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

function show(onConfirm = vi.fn(), onCancel = vi.fn()) {
  act(() =>
    root.render(
      createElement(
        ConfirmDialog,
        {
          open: true,
          title: "Revoke this transcript?",
          confirmLabel: "Revoke this transcript",
          cancelLabel: "Keep it valid",
          danger: true,
          onConfirm,
          onCancel,
        },
        "This cannot be undone.",
      ),
    ),
  );
  return { onConfirm, onCancel };
}

describe("the confirmation dialog", () => {
  it("is a modal dialog with a title, outcome-labelled buttons, and focus on the neutral one", () => {
    show();
    const dialog = document.querySelector('[role="dialog"]')!;
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    expect(document.getElementById(dialog.getAttribute("aria-labelledby")!)!.textContent).toBe("Revoke this transcript?");
    const buttons = Array.from(dialog.querySelectorAll("button")).map((b) => b.textContent);
    expect(buttons).toEqual(["Keep it valid", "Revoke this transcript"]);
    expect(document.activeElement?.textContent).toBe("Keep it valid");
  });

  it("closes on Escape and runs nothing", () => {
    const { onConfirm, onCancel } = show();
    act(() => void document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("keeps Tab inside the dialog", () => {
    show();
    const dialog = document.querySelector('[role="dialog"]')!;
    const [cancel, confirm] = Array.from(dialog.querySelectorAll("button"));
    confirm.focus();
    act(() => void document.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true })));
    expect(document.activeElement).toBe(cancel);
    act(() => void document.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", shiftKey: true, bubbles: true })));
    expect(document.activeElement).toBe(confirm);
  });

  it("confirms only when the outcome button is pressed", () => {
    const { onConfirm } = show();
    act(() => void (document.querySelectorAll('[role="dialog"] button')[1] as HTMLButtonElement).click());
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});
