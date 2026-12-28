import {
  audit,
  demoBook,
  apply,
  emptyBook,
  LedgerError,
  requireValue,
  type Action,
  type Book,
} from "./book.js";
import { validate, maxBytes } from "./backup.js";

export type Snapshot = { revision: number; book: Book; prior?: Book };
export type Change = Action | { type: "restore"; book: Book } | { type: "rollback" } | { type: "erase" };
export type Commit = { expected: number; intent: string; change: Change };
export const database = "munshi-shop-pilot";
function validSnapshot(s: Snapshot) {
  requireValue(s && Number.isSafeInteger(s.revision) && s.revision > 0, "invalid");
  validate(s.book);
  if (s.prior !== undefined) validate(s.prior);
  return s;
}
function compute(current: Snapshot, cmd: Commit): Snapshot {
  const { change, expected, intent } = cmd;
  requireValue(expected === current.revision, "stale");
  requireValue(intent.trim() && intent.length <= 120);
  const revision = expected + 1;
  switch (change.type) {
    case "restore":
      return { revision, book: validate(change.book), prior: current.book };
    case "rollback":
      requireValue(current.prior, "missing");
      return { revision, book: current.prior, prior: current.book };
    case "erase":
      return { revision, book: emptyBook("Munshi") };
    default:
      return { ...current, revision, book: apply(current.book, change, intent, new Date()) };
  }
}
// One small pilot book per profile. No await, network, or separate read between
// the version check, unique intent insert, change and read-back verification.
function transaction(db: IDBDatabase, cmd?: Commit): Promise<Snapshot> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(["books", "intents"], "readwrite");
    const books = tx.objectStore("books");
    const intents = tx.objectStore("intents");
    let next: Snapshot;
    let failure: unknown;
    const fail = (e: unknown) => {
      failure = e;
      try {
        tx.abort();
      } catch {
        /* transaction already aborted */
      }
    };
    tx.oncomplete = () => resolve(next);
    tx.onabort = () => reject(failure ?? tx.error ?? new LedgerError("aborted"));
    const read = books.get("active");
    read.onsuccess = () => {
      try {
        if (!cmd && read.result !== undefined) {
          next = validSnapshot(read.result);
          return;
        }
        if (!cmd) next = { revision: 1, book: demoBook() };
        else {
          requireValue(read.result, "stale");
          next = compute(validSnapshot(read.result), cmd);
          if (cmd.change.type === "erase") intents.clear();
          const add = intents.add(next.revision, cmd.intent);
          add.onerror = () => {
            if (add.error?.name === "ConstraintError") failure = new LedgerError("duplicate");
          };
        }
        validSnapshot(next);
        // Leave sufficient space in the file envelope for each account audit row.
        const size = new TextEncoder().encode(
          JSON.stringify({ book: next.book, totals: audit(next.book) }),
        ).byteLength;
        requireValue(size + 256 <= maxBytes, "size");
        books.put(next, "active");
        const check = books.get("active");
        check.onsuccess = () => {
          try {
            requireValue(JSON.stringify(check.result) === JSON.stringify(next), "mismatch");
          } catch (e) {
            fail(e);
          }
        };
      } catch (e) {
        fail(e);
      }
    };
  });
}
export function openPilot(onChange: () => void) {
  return new Promise<{
    load: () => Promise<Snapshot>;
    commit: (cmd: Commit) => Promise<Snapshot>;
    close: () => void;
  }>((resolve, reject) => {
    const req = indexedDB.open(database, 2);
    let blocked = false;
    req.onblocked = () => {
      blocked = true;
      reject(new LedgerError("blocked"));
    };
    req.onerror = () => reject(req.error);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (blocked) {
        req.transaction?.abort();
        return;
      }
      if (!db.objectStoreNames.contains("books")) db.createObjectStore("books");
      if (!db.objectStoreNames.contains("intents")) db.createObjectStore("intents");
    };
    req.onsuccess = () => {
      const db = req.result;
      if (blocked) {
        db.close();
        return;
      }
      const channel = typeof BroadcastChannel === "function" ? new BroadcastChannel(database) : null;
      if (channel) channel.onmessage = onChange;
      const close = () => {
        channel?.close();
        db.close();
      };
      db.onversionchange = () => {
        close();
        onChange();
      };
      db.onclose = () => onChange();
      resolve({
        load: () => transaction(db),
        commit: async (cmd) => {
          const result = await transaction(db, cmd);
          try {
            channel?.postMessage(result.revision);
          } catch {
            /* revision checks still apply */
          }
          return result;
        },
        close,
      });
    };
  });
}
export type Pilot = Awaited<ReturnType<typeof openPilot>>;
