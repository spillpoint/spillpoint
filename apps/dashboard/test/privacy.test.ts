// @vitest-environment node
//
// Cap table data never leaves the computer (CLAUDE.md, rule 5). This builds
// the page as it ships and checks two things: the browser is told to refuse
// every request the page might make, and the page's scripts contain no way to
// make one, nor any browser storage. The outside addresses it names are its
// links out, which the visitor opens or not: the release-email form and the
// repository (10h), and a new issue from the template for an export that won't
// open, shown where an import is refused (10l). The page requests nothing from any of them. The export to OCF (11n) is
// among the scripts checked: its .zip is made in memory and downloaded as a file.

import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { build } from "vite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { FORM_URL, ISSUE_URL, REPO_URL } from "../../site/links.ts";

const dashboard = resolve(import.meta.dirname, "..");
let outDir: string;
let html: string;
let scripts: { file: string; text: string }[];

beforeAll(async () => {
  outDir = mkdtempSync(join(tmpdir(), "spillpoint-build-"));
  // Build as `pnpm build` does: the test runner sets NODE_ENV=test, which would bundle React's development build instead.
  const nodeEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  try {
    await build({ root: dashboard, configFile: resolve(dashboard, "vite.config.ts"), mode: "production", logLevel: "silent", build: { outDir, emptyOutDir: true } });
  } finally {
    process.env.NODE_ENV = nodeEnv;
  }
  html = readFileSync(join(outDir, "index.html"), "utf8");
  scripts = readdirSync(join(outDir, "assets"))
    .filter((f) => f.endsWith(".js"))
    .map((f) => ({ file: f, text: readFileSync(join(outDir, "assets", f), "utf8") }));
}, 60_000);

afterAll(() => rmSync(outDir, { recursive: true, force: true }));

describe("the built page", () => {
  it("tells the browser to refuse every connection, form post and outside resource", () => {
    const meta = /<meta http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(html);
    expect(meta).not.toBeNull();
    const policy = meta![1]!.replaceAll("&#39;", "'");
    for (const directive of ["default-src 'none'", "connect-src 'none'", "form-action 'none'", "object-src 'none'", "frame-src 'none'", "base-uri 'none'", "script-src 'self'"]) {
      expect(policy).toContain(directive);
    }
    expect(policy).not.toMatch(/unsafe-inline|unsafe-eval|https?:|\*/);
    // The policy comes before anything it governs.
    expect(html.indexOf("Content-Security-Policy")).toBeLessThan(html.indexOf("<script"));
  });

  it("loads only its own files", () => {
    const sources = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => m[1]!);
    expect(sources.length).toBeGreaterThan(0);
    // Its scripts and styles in assets/, and its two icons beside index.html (10b).
    for (const source of sources) expect(source).toMatch(/^(\.\/assets\/|\.\/favicon\.svg$|\.\/favicon-32\.png$|data:)/);
  });

  it("ships its icons beside index.html, as they are in public/, and the policy lets it load them", () => {
    const icons = [...html.matchAll(/<link rel="icon" href="([^"]+)"[^>]*type="([^"]+)"/g)].map((m) => [m[1], m[2]]);
    expect(icons).toEqual([
      ["./favicon-32.png", "image/png"],
      ["./favicon.svg", "image/svg+xml"],
    ]);
    for (const name of ["favicon.svg", "favicon-32.png"]) {
      expect(readFileSync(join(outDir, name)).equals(readFileSync(join(dashboard, "public", name))), name).toBe(true);
    }
    const policy = /<meta http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(html)![1]!.replaceAll("&#39;", "'");
    expect(policy).toContain("img-src 'self'");
  });

  it("covers the export to OCF (11n): its code is in the scripts these checks read, its .zip made in memory", () => {
    const all = scripts.map(({ text }) => text).join("\n");
    for (const words of ["Export to OCF", "Download the OCF package", "application/zip"]) expect(all, words).toContain(words);
  });

  it("covers opening an OCF export with its history (12d1): its code is in the scripts these checks read", () => {
    const all = scripts.map(({ text }) => text).join("\n");
    for (const words of ["Open it with its history", "Its history can't be read as events", "The export gave no amount."]) expect(all, words).toContain(words);
  });

  it("contains no way to send anything, and keeps nothing in browser storage", () => {
    const forbidden = /\bfetch\b|XMLHttpRequest|WebSocket|EventSource|sendBeacon|RTCPeerConnection|importScripts|serviceWorker|localStorage|sessionStorage|indexedDB|document\.cookie/g;
    const found = scripts.flatMap(({ file, text }) => [...text.matchAll(forbidden)].map((m) => `${file}: ${m[0]}`));
    expect(found).toEqual([]);
  });

  it("mentions no web address except its three links out, XML namespaces and documentation links in library error messages", () => {
    const allowed = [
      /^http:\/\/www\.w3\.org\//,
      /^https:\/\/react\.dev\/errors\//,
      /^https:\/\/redux(-toolkit)?\.js\.org\/Errors/,
      /^https:\/\/github\.com\/MikeMcl\/decimal\.js/,
      // Immer's error messages point here for details.
      /^https:\/\/bit\.ly\/3cXEKWf/,
    ];
    // The three addresses the page links out to, each exactly as apps/site/links.ts has it: the release-email form and
    // the repository (10h), and a new issue from the export template (10l). Each is there, and each is read whole and
    // matched exactly, so no other address on their hosts, a longer one on GitHub say, gets through.
    const ADDRESS = /https?:\/\/[A-Za-z0-9./_%#?=&+-]+/g;
    const linksOut = [FORM_URL, REPO_URL, ISSUE_URL];
    for (const link of linksOut) {
      expect(link.match(ADDRESS)?.[0], link).toBe(link);
      expect(scripts.some(({ text }) => text.includes(link)), link).toBe(true);
    }
    const addresses = scripts.flatMap(({ text }) => [...text.matchAll(ADDRESS)].map((m) => m[0]));
    expect(addresses.filter((a) => !linksOut.includes(a) && !allowed.some((r) => r.test(a)))).toEqual([]);
  });
});
