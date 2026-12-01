import { describe, expect, it } from "vitest";

import { failStep, finishSteps, initialStepper, startStep } from "../src/ui/stepper.js";

const ids = ["sign", "check", "approve", "record"];

describe("the signing steps", () => {
  it("start with everything waiting", () => {
    expect(Object.values(initialStepper(ids).status)).toEqual(["waiting", "waiting", "waiting", "waiting"]);
  });

  it("mark earlier steps done as each new one starts", () => {
    let s = startStep(initialStepper(ids), ids, "sign");
    expect(s.status).toEqual({ sign: "active", check: "waiting", approve: "waiting", record: "waiting" });
    s = startStep(s, ids, "approve");
    expect(s.status).toEqual({ sign: "done", check: "done", approve: "active", record: "waiting" });
  });

  it("finish leaves every step done", () => {
    const s = finishSteps(startStep(initialStepper(ids), ids, "record"));
    expect(Object.values(s.status)).toEqual(["done", "done", "done", "done"]);
  });

  it("fails the running step, keeps the earlier ones done and the later ones waiting, and says what failed", () => {
    const running = startStep(initialStepper(ids), ids, "approve");
    const s = failStep(running, ids, "You declined the request in your wallet.");
    expect(s.status).toEqual({ sign: "done", check: "done", approve: "failed", record: "waiting" });
    expect(s.failure).toEqual({ id: "approve", message: "You declined the request in your wallet." });
  });

  it("fails the first step when nothing had started", () => {
    const s = failStep(initialStepper(ids), ids, "x");
    expect(s.status.sign).toBe("failed");
  });
});
