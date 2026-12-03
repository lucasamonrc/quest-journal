import { describe, expect, it } from "vitest";
import { addWeeks } from "../../src/domain/week";
import {
  openCount,
  parseInline,
  safeHref,
  shortDay,
  weekNumber,
  weekRange,
} from "../../src/ui/logic/format";
import type { Page, Todo } from "../../src/ui/api/client";
import {
  dragLists,
  dragOver,
  dropTarget,
  insertTodo,
  placeTodo,
  stepTarget,
} from "../../src/ui/logic/ledger";
import { escapeBlockStarts } from "../../src/ui/logic/markdown";
import { neighbors, weekList } from "../../src/ui/logic/navigation";
import { shortcutFor } from "../../src/ui/logic/shortcuts";

describe("weekRange", () => {
  it.each([
    ["2026-11-22", "22 – 28 Nov 2026"],
    ["2026-11-29", "29 Nov – 5 Dec 2026"],
    ["2026-12-27", "27 Dec 2026 – 2 Jan 2027"],
  ])("%s → %s", (date, label) => expect(weekRange(date)).toBe(label));
});

it("formats ledger dates and ISO week numbers", () => {
  expect(shortDay("2026-11-29")).toBe("29 Nov");
  expect(weekNumber("2026-11-22")).toBe(48);
  expect(weekNumber("2026-12-27")).toBe(53);
  expect(weekNumber("2027-01-03")).toBe(1);
});

it("adds weeks across months and years", () => {
  expect(addWeeks("2026-11-22", 1)).toBe("2026-11-29");
  expect(addWeeks("2026-12-27", 1)).toBe("2027-01-03");
  expect(addWeeks("2026-11-22", -3)).toBe("2026-11-01");
});

it("counts open to-dos across sections", () => {
  expect(openCount({ priority: { open: 2 }, general: { open: 1 } })).toBe(3);
});

describe("parseInline", () => {
  it("reads bold, italic, strike, code, and links", () => {
    expect(
      parseInline("**Ship** the *UI* ~~now~~ `cf` [docs](https://x.dev) https://y.dev"),
    ).toEqual([
      { kind: "strong", text: "Ship" },
      { kind: "text", text: " the " },
      { kind: "em", text: "UI" },
      { kind: "text", text: " " },
      { kind: "strike", text: "now" },
      { kind: "text", text: " " },
      { kind: "code", text: "cf" },
      { kind: "text", text: " " },
      { kind: "link", text: "docs", href: "https://x.dev" },
      { kind: "text", text: " " },
      { kind: "link", text: "https://y.dev", href: "https://y.dev" },
    ]);
  });

  it("reads the escapes and entities the editor writes", () => {
    expect(parseInline(String.raw`\- buy \*\*milk\*\* &lt;2&gt;`)).toEqual([
      { kind: "text", text: "- buy **milk** <2>" },
    ]);
    expect(parseInline(String.raw`*a \*\*b\*\* c*`)).toEqual([{ kind: "em", text: "a **b** c" }]);
  });

  it("leaves plain text alone", () => {
    expect(parseInline("buy milk")).toEqual([{ kind: "text", text: "buy milk" }]);
  });

  it("only links http(s) and mailto", () => {
    expect(safeHref("javascript:alert(1)")).toBeNull();
    expect(safeHref("mailto:me@example.com")).toBe("mailto:me@example.com");
  });
});

describe("navigation", () => {
  // A gap: nothing on 2026-11-01.
  const weeks = weekList(["2026-11-15", "2026-11-08", "2026-10-25"], "2026-11-22");

  it("lists every page plus the current week, newest first", () => {
    expect(weeks).toEqual(["2026-11-22", "2026-11-15", "2026-11-08", "2026-10-25"]);
  });

  it("steps over gaps to the nearest page", () => {
    expect(neighbors(weeks, "2026-11-08")).toEqual({ newer: "2026-11-15", older: "2026-10-25" });
    expect(neighbors(weeks, "2026-11-01")).toEqual({ newer: "2026-11-08", older: "2026-10-25" });
    expect(neighbors(weeks, "2026-11-22")).toEqual({ newer: null, older: "2026-11-15" });
  });

  it("maps keys to shortcuts", () => {
    expect(["[", "]", "?", "n", "j", "k", "x", "Enter", "q"].map(shortcutFor)).toEqual([
      "older",
      "newer",
      "help",
      "new",
      "next",
      "prev",
      "toggle",
      "edit",
      null,
    ]);
  });
});

const todo = (id: string, section: Todo["section"]): Todo => ({
  id,
  date: "2026-11-22",
  section,
  text: id,
  status: "open",
  position: "a",
  carryCount: 0,
  carriedFromId: null,
  movedTo: null,
  completedAt: null,
  createdAt: "2026-11-22T00:00:00.000Z",
  updatedAt: "2026-11-22T00:00:00.000Z",
});
const ids = (p: Page) => [p.priority.map((t) => t.id), p.general.map((t) => t.id)];

describe("ledger edits", () => {
  const page: Page = {
    date: "2026-11-22",
    notes: "",
    rev: 1,
    priority: [todo("p1", "priority"), todo("p2", "priority")],
    general: [todo("g1", "general"), todo("g2", "general")],
    createdAt: "2026-11-22T00:00:00.000Z",
    updatedAt: "2026-11-22T00:00:00.000Z",
  };

  it("inserts after a row, or at the end", () => {
    expect(ids(insertTodo(page, todo("new", "priority"), "p1"))[0]).toEqual(["p1", "new", "p2"]);
    expect(ids(insertTodo(page, todo("new", "general")))[1]).toEqual(["g1", "g2", "new"]);
    expect(ids(insertTodo(page, todo("new", "general"), "missing"))[1]).toEqual([
      "g1",
      "g2",
      "new",
    ]);
  });

  it("places a to-do and reports its new neighbours", () => {
    const within = placeTodo(page, "p2", "priority", 0);
    expect(ids(within.page)[0]).toEqual(["p2", "p1"]);
    expect([within.after, within.before]).toEqual([undefined, "p1"]);

    const across = placeTodo(page, "p1", "general", 1);
    expect(ids(across.page)).toEqual([["p2"], ["g1", "p1", "g2"]]);
    expect(across.page.general[1]?.section).toBe("general");
    expect([across.after, across.before]).toEqual(["g1", "g2"]);
  });

  it("makes room in the other section while dragging", () => {
    const lists = dragLists(page);
    expect(dragOver(lists, "p1", "g2")).toEqual({ priority: ["p2"], general: ["g1", "p1", "g2"] });
    expect(dragOver(lists, "g1", "section:priority")).toEqual({
      priority: ["p1", "p2", "g1"],
      general: ["g2"],
    });
    // Within one section the sortable strategy animates; the lists don't change.
    expect(dragOver(lists, "p1", "p2")).toBe(lists);
  });

  it("drops across sections where the drag left it", () => {
    const lists = dragOver(dragLists(page), "p1", "g2");
    // Released over the row it crossed at: stays just before it.
    expect(dropTarget(page, lists, "p1", "g2", "g2")).toEqual({ section: "general", index: 1 });
    // Released over the empty end of the section.
    const toEnd = dragOver(dragLists(page), "p1", "section:general");
    expect(dropTarget(page, toEnd, "p1", "section:general", "section:general")).toEqual({
      section: "general",
      index: 2,
    });
  });

  it("reorders within a section onto the row dropped on", () => {
    const lists = dragLists(page);
    expect(dropTarget(page, lists, "p1", "p2")).toEqual({ section: "priority", index: 1 });
    expect(dropTarget(page, lists, "p2", "p1")).toEqual({ section: "priority", index: 0 });
    expect(dropTarget(page, lists, "g1", "g1")).toEqual({ section: "general", index: 0 });
  });

  it("counts moved to-dos when mapping a drop back onto the page", () => {
    const withMoved: Page = {
      ...page,
      general: [
        todo("g1", "general"),
        { ...todo("gm", "general"), status: "moved" },
        todo("g2", "general"),
      ],
    };
    const lists = dragLists(withMoved);
    expect(lists.general).toEqual(["g1", "g2"]);
    // g2 dropped on g1 goes first; index 0 in the full list (moved one included).
    expect(dropTarget(withMoved, lists, "g2", "g1")).toEqual({ section: "general", index: 0 });
    // g1 dropped on g2 goes right after g2, past the moved row.
    expect(dropTarget(withMoved, lists, "g1", "g2")).toEqual({ section: "general", index: 2 });
  });

  it("steps within a section and across the Priority / General boundary", () => {
    expect(stepTarget(page, "p1", 1)).toEqual({ section: "priority", index: 1 });
    expect(stepTarget(page, "p2", 1)).toEqual({ section: "general", index: 0 });
    expect(stepTarget(page, "g1", -1)).toEqual({ section: "priority", index: 2 });
    expect(stepTarget(page, "p1", -1)).toBeNull();
    expect(stepTarget(page, "g2", 1)).toBeNull();
  });
});

describe("escapeBlockStarts", () => {
  it.each([
    ["# not a heading", String.raw`\# not a heading`],
    ["- not a list", String.raw`\- not a list`],
    ["+ x", String.raw`\+ x`],
    ["1. not ordered", String.raw`1\. not ordered`],
    ["2) nor this", String.raw`2\) nor this`],
    ["2026. A year", String.raw`2026\. A year`],
    ["---", String.raw`\---`],
    ["===", String.raw`\===`],
    ["~~~", String.raw`\~~~`],
  ])("%s", (md, escaped) => expect(escapeBlockStarts(md)).toBe(escaped));

  it("leaves ordinary text and mid-line markers alone", () => {
    for (const md of ["#hashtag", "-5 degrees", "a - b", "v2.0 shipped", "**bold**", "~~gone~~"]) {
      expect(escapeBlockStarts(md)).toBe(md);
    }
  });

  it("escapes each line", () => {
    expect(escapeBlockStarts("one\n- two")).toBe(String.raw`one` + "\n" + String.raw`\- two`);
  });
});
