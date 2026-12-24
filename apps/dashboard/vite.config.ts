/// <reference types="vitest/config" />
// The dashboard's build. Five things matter here:
// - "spillpoint" resolves to the engine's sources, not its built dist/, so the
//   dashboard always runs the current engine with no build step (M3 plan).
// - The example is read from the locked cases at build time and reduced to
//   the input it needs, so it can't drift from the tests. Millrace comes as its
//   ledger, its company, holders, plan and events, and the page builds its cap
//   table from them with the engine (M4i, 12d4); no expected.json is read or
//   shipped.
// - No network: the built page loads nothing from anywhere else.
// - The page's footer names the engine version and the commit it was built
//   from (M3e review).
// - A Content-Security-Policy on the built page, so the browser itself refuses
//   any request the page might try to make: cap table data never leaves the
//   computer (CLAUDE.md, rule 5).

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import type { Plugin } from "vite";

const repo = resolve(import.meta.dirname, "../..");
const casesDir = resolve(repo, "cases");

/**
 * The example the picker offers (12d4): Millrace, recorded from its papers, every event dated and its rounds as issued
 * (`cases/ledger-04-millrace-recorded`), sold on the terms and over the range `cases/millrace` gives. The page marks
 * its papers as had: a made-up company has them all, and a visitor finds nothing left to do.
 */
const EXAMPLES = [{ id: "millrace", label: "Millrace Robotics", ledger: "ledger-04-millrace-recorded", exit: "millrace", papersHad: true, defaultExitValue: "100000000" }];

function examples(): Plugin {
  const id = "virtual:examples";
  return {
    name: "spillpoint-examples",
    resolveId: (source) => (source === id ? `\0${id}` : null),
    load(loadId) {
      if (loadId !== `\0${id}`) return null;
      const inputs = (name: string) => {
        const path = resolve(casesDir, name, "inputs.json");
        this.addWatchFile(path);
        return JSON.parse(readFileSync(path, "utf8"));
      };
      const out = EXAMPLES.map((e) => {
        const { company, holders, plan, events } = inputs(e.ledger);
        // C2: the exit runs on the cap table after its Series B, which the page builds from its events.
        return { id: e.id, label: e.label, fictional: true, defaultExitValue: e.defaultExitValue, exit: inputs(e.exit).exit, company: { company, holders, plan, events }, papersHad: e.papersHad };
      });
      return `export default ${JSON.stringify(out)};`;
    },
  };
}

/**
 * What the page was built from, for its footer: the engine's version, and
 * the commit, since the page runs the engine's sources from main, which can
 * be ahead of the published version. A build with uncommitted changes says
 * so. Read once, at build time; the page fetches nothing to show it.
 */
function buildInfo(): Plugin {
  const id = "virtual:build";
  const engineVersion: string = JSON.parse(readFileSync(resolve(repo, "packages/engine/package.json"), "utf8")).version;
  const git = (...args: string[]) => execFileSync("git", args, { cwd: repo, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  let commit = "unknown commit";
  try {
    commit = git("rev-parse", "--short=7", "HEAD");
    if (git("status", "--porcelain")) commit += ", modified";
  } catch {
    // Not a git checkout (a source archive, say): the version still shows.
  }
  return {
    name: "spillpoint-build-info",
    resolveId: (source) => (source === id ? `\0${id}` : null),
    load: (loadId) => (loadId === `\0${id}` ? `export default ${JSON.stringify({ engineVersion, commit })};` : null),
  };
}

/**
 * Everything the built page may load: its own scripts, worker and styles,
 * and nothing else. connect-src 'none' blocks fetch, XMLHttpRequest,
 * WebSocket, EventSource and beacons; form-action 'none' blocks form posts.
 * The page saves by downloading a file it makes itself, which needs none of
 * these.
 */
export const CONTENT_SECURITY_POLICY = [
  "default-src 'none'",
  "script-src 'self'",
  "worker-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "connect-src 'none'",
  "font-src 'none'",
  "media-src 'none'",
  "object-src 'none'",
  "frame-src 'none'",
  "manifest-src 'none'",
  "form-action 'none'",
  "base-uri 'none'",
].join("; ");

/** Adds the policy to the built page. The dev server is left without it: its live reload needs a connection. */
function contentSecurityPolicy(): Plugin {
  return {
    name: "spillpoint-csp",
    apply: "build",
    transformIndexHtml: () => [{ tag: "meta", attrs: { "http-equiv": "Content-Security-Policy", content: CONTENT_SECURITY_POLICY }, injectTo: "head-prepend" }],
  };
}

export default defineConfig({
  // Every path relative, so the same build works at spillpoint.io/ and at the old spillpoint.github.io/spillpoint/ (10h):
  // its files load from wherever the page itself loaded, never from the other address, which the page's policy would
  // refuse. apps/fund/test/site.test.ts checks both addresses.
  base: "./",
  plugins: [react(), examples(), buildInfo(), contentSecurityPolicy()],
  resolve: {
    alias: { spillpoint: resolve(repo, "packages/engine/src/index.ts") },
  },
  worker: { format: "es" },
  // Vite's module-preload helper calls fetch() on the page's own files.
  // Modern browsers don't need it, and a page that makes no network requests
  // shouldn't contain one.
  build: { modulePreload: { polyfill: false } },
  test: {
    environment: "jsdom",
    // Some tests do real work: Millrace's breakpoints twice, or a case built click by click. They take about a
    // second alone, but a busy machine or CI runner can stretch that past the 5-second default.
    testTimeout: 20_000,
    include: ["test/**/*.test.{ts,tsx}"],
    setupFiles: ["test/setup.ts"],
  },
});
