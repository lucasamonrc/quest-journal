import { describe, expect, it } from "vitest";
import { NotesSaver } from "../../src/ui/logic/notes";

/** A fake server: each send waits until the test resolves it. */
function fakeServer(startRev: number) {
  const calls: { notes: string; rev: number; settle: (ok: boolean) => void }[] = [];
  let rev = startRev;
  const send = (notes: string, base: number) =>
    new Promise<number | undefined>((resolve) => {
      calls.push({
        notes,
        rev: base,
        settle: (ok) => resolve(ok ? (rev = base + 1) : undefined),
      });
    });
  return { calls, send, rev: () => rev };
}

const tick = () => new Promise((r) => setTimeout(r, 0));

describe("NotesSaver", () => {
  it("sends one save at a time, each on the revision the last one returned", async () => {
    const server = fakeServer(3);
    const saver = new NotesSaver(3, server.send);

    saver.save("a");
    saver.save("ab"); // in flight: queued
    saver.save("abc"); // replaces the queued text
    expect(server.calls.map((c) => [c.notes, c.rev])).toEqual([["a", 3]]);
    expect(saver.busy).toBe(true);

    server.calls[0]?.settle(true);
    await tick();
    expect(server.calls.map((c) => [c.notes, c.rev])).toEqual([
      ["a", 3],
      ["abc", 4],
    ]);

    server.calls[1]?.settle(true);
    await tick();
    expect(saver.rev).toBe(5);
    expect(saver.busy).toBe(false);
  });

  it("holds edits after a failure until resumed, then sends the newest", async () => {
    const server = fakeServer(1);
    const saver = new NotesSaver(1, server.send);

    saver.save("mine");
    server.calls[0]?.settle(false); // e.g. 412: changed elsewhere
    await tick();
    expect(saver.busy).toBe(true);

    saver.save("mine, more"); // typed during the conflict: nothing is sent
    await tick();
    expect(server.calls).toHaveLength(1);

    saver.resume(7); // "Keep mine" after reading the server's revision
    expect(server.calls.at(-1)).toMatchObject({ notes: "mine, more", rev: 7 });
    server.calls.at(-1)?.settle(true);
    await tick();
    expect([saver.rev, saver.busy]).toEqual([8, false]);
  });

  it("drops queued text on reload and continues from the server's revision", async () => {
    const server = fakeServer(2);
    const saver = new NotesSaver(2, server.send);

    saver.save("stale");
    server.calls[0]?.settle(false);
    await tick();

    saver.discard();
    saver.resume(9);
    expect(server.calls).toHaveLength(1);
    expect([saver.rev, saver.busy]).toEqual([9, false]);

    saver.save("fresh");
    expect(server.calls.at(-1)).toMatchObject({ notes: "fresh", rev: 9 });
  });
});
