// The page's title line (11o), in its three places. The masthead's is a label, with no full stop; the description,
// which a search result shows, is a sentence, with one; the tab's title is the line shortened for a tab and a search
// result, after the name (Jordan, 11o's review).

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { App } from "../src/App.tsx";

const html = readFileSync(resolve(import.meta.dirname, "../index.html"), "utf8");

describe("the page's title line", () => {
  it("is the tab's title, shortened: spillpoint, then your cap table and who gets what", () => {
    expect(/<title>([^<]*)<\/title>/.exec(html)![1]).toBe("spillpoint: your cap table and who gets what when the company is sold");
    // In the document a browser opens, the one title.
    expect(html.match(/<title>/g)).toHaveLength(1);
  });

  it("is the page's description as a sentence, with its full stop", () => {
    expect(/<meta name="description" content="([^"]*)"/.exec(html)![1]).toBe(
      "Your cap table, kept from your papers, and who gets what when the company is sold.",
    );
  });

  it("is the masthead's label under the wordmark, with no full stop", () => {
    render(<App />);
    const tagline = screen.getByRole("banner").querySelector(".masthead__tagline")!;
    expect(tagline.textContent).toBe("Your cap table, kept from your papers, and who gets what when the company is sold");
  });
});
