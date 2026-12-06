import { describe, expect, it } from "vitest";

import { createConcurrencyLimiter } from "@/lib/async/concurrency-limiter";

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

describe("createConcurrencyLimiter", () => {
  it("no ejecuta más tareas a la vez que el límite y respeta el orden", async () => {
    const limit = createConcurrencyLimiter(2);
    const gates = [deferred(), deferred(), deferred()];
    const started: number[] = [];

    const runs = gates.map((gate, index) =>
      limit(async () => {
        started.push(index);
        await gate.promise;
        return index;
      }),
    );

    await Promise.resolve();
    expect(started).toEqual([0, 1]);

    gates[0].resolve();
    await runs[0];
    await Promise.resolve();
    expect(started).toEqual([0, 1, 2]);

    gates[1].resolve();
    gates[2].resolve();
    await expect(Promise.all(runs)).resolves.toEqual([0, 1, 2]);
  });

  it("libera el hueco aunque la tarea falle", async () => {
    const limit = createConcurrencyLimiter(1);

    await expect(limit(() => Promise.reject(new Error("boom")))).rejects.toThrow("boom");
    await expect(limit(() => Promise.resolve("ok"))).resolves.toBe("ok");
  });
});
