// 12g's sweep (O27): an OCF package with one field of one object left out, empty, or naming a security, class or holder
// the package doesn't have. On a package readOcf reads, readOcfLedger gives a ledger, or refuses with a HistoryRefusal
// or an ImportRefusal, and no message has a list or a date that came out empty. `test/history-refuses.test.ts` tries
// each field of each kind of object once; `scripts/history-sweep.ts` tries every one, locally.

import { HistoryRefusal, ImportRefusal, readOcf, readOcfLedger } from "../../src/index.ts";
import type { OcfFile } from "../../src/index.ts";

type Json = Record<string, any>;
type Path = (string | number)[];

/** One change to a package: whose field, and what was done to it. */
export interface Tried {
  /** The kind of object, the field's path in it, and the change: "TX_STOCK_REPURCHASE price.amount emptied". */
  what: string;
  /** The object it was, by id. */
  on: string;
  files: OcfFile[];
}

/** Every field in an object, and every item of every list, by its path. */
const paths = (value: unknown, at: Path = []): Path[] => {
  if (Array.isArray(value)) return value.flatMap((x, i) => [[...at, i], ...paths(x, [...at, i])]);
  if (value === null || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([k, x]) => [[...at, k], ...paths(x, [...at, k])]);
};
const at = (value: unknown, path: Path): any => path.reduce((o: any, k) => o[k], value);
const empty = (was: unknown) => (Array.isArray(was) ? [] : was !== null && typeof was === "object" ? {} : "");

/** Whether a field is an id, or an item of a list of them. */
const isId = (path: Path) => /^id$|_ids?$/.test(String([...path].reverse().find((k) => typeof k === "string")));

/**
 * A package with each field of each object changed, one at a time. With `seen`, only the first object to have a field
 * is changed there, so each kind of object's fields are each tried once.
 */
export function* eachChange(files: readonly OcfFile[], seen?: Set<string>): Generator<Tried> {
  for (const [f, file] of files.entries()) {
    const content = file.content as Json;
    const manifest = content.file_type === "OCF_MANIFEST_FILE";
    const objects: [string, Path][] = manifest ? [["Manifest", []]] : (content.items as Json[]).map((o, i) => [String(o.object_type), ["items", i]]);
    for (const [type, root] of objects) {
      const object = at(content, root) as Json;
      for (const path of paths(object)) {
        const was = at(object, path);
        const changes = ["removed", "emptied", ...(typeof was === "string" && isId(path) ? ["unknown"] : [])];
        for (const how of changes) {
          const what = `${type} ${path.map((k) => (typeof k === "number" ? "[]" : k)).join(".")} ${how}`;
          if (seen?.has(what)) continue;
          seen?.add(what);
          const changed = structuredClone(content);
          const parent = at(changed, [...root, ...path.slice(0, -1)]);
          const last = path.at(-1)!;
          if (how !== "removed") parent[last] = how === "emptied" ? empty(was) : "nowhere";
          else if (Array.isArray(parent)) parent.splice(last as number, 1);
          else delete parent[last];
          yield { what, on: String(object.id ?? "the manifest"), files: files.map((x, i) => (i === f ? { ...x, content: changed } : x)) };
        }
      }
    }
  }
}

/** What a list or a date that came out empty leaves in a message. */
const HOLES = /, ,|undefined|NaN/;

/** What a package gave: how it ended, and what's wrong with that, if anything is. */
export interface SweepOutcome {
  ended: "refused by readOcf" | "read" | "HistoryRefusal" | "ImportRefusal" | "threw";
  wrong: string | null;
}

export function sweepOutcome(files: OcfFile[]): SweepOutcome {
  const refused = (ended: SweepOutcome["ended"], e: Error): SweepOutcome => ({ ended, wrong: HOLES.test(e.message) ? `${ended}: ${e.message}` : null });
  const threw = (by: string, e: unknown): SweepOutcome => ({ ended: "threw", wrong: `${by} threw ${e instanceof Error ? `${e.name}: ${e.message}` : String(e)}` });
  try {
    readOcf(files);
  } catch (e) {
    return e instanceof ImportRefusal ? refused("refused by readOcf", e) : threw("readOcf", e);
  }
  try {
    readOcfLedger(files);
    return { ended: "read", wrong: null };
  } catch (e) {
    if (e instanceof HistoryRefusal) return refused("HistoryRefusal", e);
    if (e instanceof ImportRefusal) return refused("ImportRefusal", e);
    return threw("readOcfLedger", e);
  }
}
