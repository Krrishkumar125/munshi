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
import { beginPass, collectionSample, passFor, type Pass } from "./collections.js";

// Trial dates are local metadata. They never enter a portable Book or a monetary event.
export type Snapshot = { revision: number; book: Book; prior?: Book; passes?: Pass[] };
export type Change =
  | Action
  | { type: "activate"; reviewed: string }
  | { type: "restore"; book: Book }
  | { type: "rollback" }
  | { type: "erase" }
  | { type: "reset-demo" };
export type Commit = { expected: number; intent: string; change: Change };
export const database = "munshi-shop-pilot";
const practiceDatabase = "munshi-shop-practice";
// A broken slot must never overwrite, or prevent export of, its healthy sibling.
// Keep the original record untouched until the owner has checked the rescue file.
export class Recovery extends LedgerError {
  constructor(
    readonly revision: number,
    readonly slot: "book" | "prior",
    readonly intact: Book,
  ) {
    super("recovery");
  }
}
function validSnapshot(s: Snapshot) {
  requireValue(s && Number.isSafeInteger(s.revision) && s.revision > 0, "invalid");
  validate(s.book);
  if (s.prior !== undefined) validate(s.prior);
  return s;
}
function loadSnapshot(s: Snapshot) {
  try {
    return validSnapshot(s);
  } catch (error) {
    if (!s || !Number.isSafeInteger(s.revision)) throw error;
    for (const slot of ["book", "prior"] as const) {
      const copy = s[slot];
      if (!copy) continue;
      try {
        validate(copy);
      } catch {
        continue;
      }
      throw new Recovery(s.revision, slot, copy);
    }
    throw error;
  }
}

// Check a displayed copy before letting text or a file leave the tab. This is
// read-only even when the active record is missing. Never seed demo data here.
function check(db: IDBDatabase, revision: number, book: Book, slot: "book" | "prior" = "book") {
  return new Promise<boolean>((resolve, reject) => {
    const tx = db.transaction("books", "readonly");
    const read = tx.objectStore("books").get("active");
    tx.onabort = () => reject(tx.error);
    tx.oncomplete = () => {
      const value: Snapshot | undefined = read.result;
      try {
        resolve(value?.revision === revision && JSON.stringify(value[slot]) === JSON.stringify(book));
      } catch {
        resolve(false);
      }
    };
  });
}
function compute(current: Snapshot, cmd: Commit): Snapshot {
  const { change, expected, intent } = cmd;
  requireValue(expected === current.revision, "stale");
  requireValue(intent.trim() && intent.length <= 120);
  const revision = expected + 1;
  switch (change.type) {
    case "activate": {
      const shop = current.book.shopId;
      const next = beginPass(passFor(current.passes, shop), shop, change.reviewed, new Date());
      const previous = current.prior && passFor(current.passes, current.prior.shopId);
      return {
        ...current,
        revision,
        passes: previous && previous.shopId !== shop ? [next, previous] : [next],
      };
    }
    case "restore":
      requireValue(JSON.stringify(change.book) !== JSON.stringify(current.book), "unchanged");
      // Keep metadata only for the two books still held on this device.
      return {
        revision,
        book: validate(change.book),
        prior: current.book,
        passes: [...new Set([change.book.shopId, current.book.shopId])].flatMap(
          (id) => passFor(current.passes, id) ?? [],
        ),
      };
    case "rollback":
      requireValue(current.prior, "missing");
      return { ...current, revision, book: current.prior, prior: current.book };
    case "reset-demo":
      return { revision, book: collectionSample() };
    case "erase":
      return { revision, book: emptyBook("Munshi") };
    default:
      return { ...current, revision, book: apply(current.book, change, intent, new Date()) };
  }
}
// One small pilot book per profile. No await, network, or separate read between
// the version check, unique intent insert, change and read-back verification.
function transaction(db: IDBDatabase, cmd?: Commit, sample = false): Promise<Snapshot> {
  return new Promise((resolve, reject) => {
    const practice = db.name === practiceDatabase;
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
        if (practice && read.result !== undefined)
          requireValue(read.result.book?.demo === true && !read.result.prior, "invalid");
        if (cmd) {
          requireValue(
            practice
              ? !["restore", "rollback", "erase"].includes(cmd.change.type)
              : cmd.change.type !== "reset-demo",
            "invalid",
          );
        }
        if (!cmd && read.result !== undefined) {
          next = loadSnapshot(read.result);
          return;
        }
        if (!cmd) {
          const count = intents.count();
          count.onsuccess = () => {
            if (count.result) fail(new LedgerError("missing"));
          };
          next = { revision: 1, book: sample ? collectionSample() : demoBook() };
        } else {
          requireValue(read.result, "stale");
          next = compute(validSnapshot(read.result), cmd);
          if (cmd.change.type === "erase" || cmd.change.type === "reset-demo") intents.clear();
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
export function openPilot(onChange: () => void, practice = false) {
  const name = practice ? practiceDatabase : database;
  return new Promise<{
    load: (sample?: boolean) => Promise<Snapshot>;
    check: (revision: number, book: Book, slot?: "book" | "prior") => Promise<boolean>;
    commit: (cmd: Commit) => Promise<Snapshot>;
    close: () => void;
  }>((resolve, reject) => {
    const req = indexedDB.open(name, 2);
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
      let channel: BroadcastChannel | undefined;
      try {
        if (typeof BroadcastChannel === "function") channel = new BroadcastChannel(name);
      } catch {
        // Some embedded browsers expose the constructor but block its use.
      }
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
        load: (sample) => transaction(db, undefined, sample),
        check: (revision, book, slot) => check(db, revision, book, slot),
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
