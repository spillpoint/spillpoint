// The page's examples as they were until 12d4, read from the locked cases: Millrace built from its rounds worked out from
// their terms (`cases/millrace`), two of its grants with no date, no company record or plan, no paper marked as had; and
// case 4 (`cases/edge-04-participating-capped`), the "Simple example". Since 12d4 the page opens on Millrace recorded from
// its papers instead, its one example.
//
// A test that needs the worked-out Millrace, to record a round from its papers, change a round's terms or check what a
// grant with no date says, opens the page on it:
//
//   vi.mock("virtual:examples", () => import("./workedOut.ts"));

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import type { Example } from "virtual:examples";

const inputs = (name: string) => JSON.parse(readFileSync(resolve(import.meta.dirname, "../../../cases", name, "inputs.json"), "utf8"));
const millrace = inputs("millrace");

const examples: Example[] = [
  { id: "millrace", label: "Millrace Robotics", fictional: true, defaultExitValue: "100000000", exit: millrace.exit, company: { holders: millrace.holders, events: millrace.events } },
  {
    id: "edge-04-participating-capped",
    label: "Simple example: one series, capped participation",
    fictional: true,
    defaultExitValue: "40000000",
    exit: inputs("edge-04-participating-capped").exit,
  },
];
export default examples;
