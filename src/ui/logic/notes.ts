// Saving a page's notes. Notes carry a revision: every save sends `If-Match` with the
// revision it was based on, so two tabs (or an agent) can't silently overwrite each other.
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { type Page, api } from "../api/client";
import { storeFor } from "./todos";

/**
 * One notes save in flight at a time, each based on the revision the last one returned.
 * Without the queue, a save sent while another is in flight would carry a stale revision and
 * conflict with our own earlier save. Edits made meanwhile collapse into the next save.
 */
export class NotesSaver {
  private next: string | null = null;
  private running = false;
  private stopped = false;

  constructor(
    private revision: number,
    /** Sends one save; resolves the new revision, or `undefined` when it failed. */
    private readonly send: (notes: string, rev: number) => Promise<number | undefined>,
  ) {}

  get rev() {
    return this.revision;
  }

  /** Saving, waiting to save, or stopped by a failure. */
  get busy() {
    return this.running || this.next !== null || this.stopped;
  }

  /** Queues `notes`. After a failure it waits for `resume`. */
  save(notes: string) {
    this.next = notes;
    if (!this.running && !this.stopped) void this.pump();
  }

  /**
   * Continues after a failure: from `rev` (the server's latest) when given, saving `notes`
   * when given, else the newest queued text.
   */
  resume(rev?: number, notes?: string) {
    if (rev !== undefined) this.revision = rev;
    if (notes !== undefined) this.next = notes;
    this.stopped = false;
    if (!this.running && this.next !== null) void this.pump();
  }

  /** Drops queued text (the editor now shows the server's notes). */
  discard() {
    this.next = null;
  }

  private async pump() {
    this.running = true;
    while (this.next !== null && !this.stopped) {
      const notes = this.next;
      this.next = null;
      // oxlint-disable-next-line no-await-in-loop -- each save needs the previous revision
      const rev = await this.send(notes, this.revision);
      if (rev === undefined) {
        // Keep the newest text queued for a retry.
        this.next ??= notes;
        this.stopped = true;
      } else {
        this.revision = rev;
      }
    }
    this.running = false;
  }
}

type Editor = {
  /** The editor's current text, saved or not. */
  current: () => string;
  /** Show the server's notes, dropping local edits. */
  replace: (notes: string) => void;
};

/**
 * The notes saver for one page, plus the conflict actions shown as "Changed elsewhere —
 * Reload / Keep mine".
 */
export function useNotesSaver(page: Page, editor: Editor) {
  const qc = useQueryClient();
  const date = page.date;
  // The revision the page loaded at; later revisions flow through the saver.
  const [initialRev] = useState(page.rev);
  const latest = useRef(editor);
  useEffect(() => {
    latest.current = editor;
  });

  return useMemo(() => {
    const store = storeFor(date);
    const key = ["page", date] as const;

    const fetchLatest = async () => {
      const server = await api.getPage(date);
      qc.setQueryData<Page>(key, (p) =>
        p ? { ...p, notes: server.notes, rev: server.rev, updatedAt: server.updatedAt } : server,
      );
      return server;
    };

    // Show what's on the server, dropping this tab's unsaved edit.
    const reload = () =>
      void store.track(
        "notes",
        async () => {
          const server = await fetchLatest();
          saver.discard();
          saver.resume(server.rev);
          latest.current.replace(server.notes);
          return true;
        },
        reload,
      );

    const saver: NotesSaver = new NotesSaver(initialRev, (notes, rev) =>
      store.track(
        "notes",
        async () => {
          const saved = await api.updatePage(date, notes, rev);
          qc.setQueryData<Page>(key, (p) =>
            p ? { ...p, notes: saved.notes, rev: saved.rev, updatedAt: saved.updatedAt } : p,
          );
          return saved.rev;
        },
        () => saver.resume(),
        () => ({
          kind: "conflict",
          reload,
          // Save this tab's text over the newer revision.
          keepMine: () =>
            void fetchLatest()
              .then((server) => saver.resume(server.rev, latest.current.current()))
              .catch(() => saver.resume(undefined, latest.current.current())),
        }),
      ),
    );
    return saver;
  }, [date, qc, initialRev]);
}
