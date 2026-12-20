import { describe, expect, it } from "vitest";
import { assembleDeck, buildPrintHtml, inlineImages, tryParseDeck } from "./deckImport";
import { parseDeck } from "./htmlDeck";

const PNG = "data:image/png;base64,AAAA";

describe("deck import (CORE-519)", () => {
  it("@CORE-519 AC5 builds one deck from deck.css, deck.json order and slides/*.html", () => {
    const html = assembleDeck([
      { name: "project/deck.css", text: "section{color:#fff}" },
      { name: "project/deck.json", text: JSON.stringify({ slides: ["slides/b.html", "slides/a.html"] }) },
      { name: "slides/a.html", text: "<section><h1>A</h1></section>" },
      { name: "slides/b.html", text: "<h1>B</h1>" },
    ]);
    const deck = parseDeck(html);
    expect(deck.slides).toHaveLength(2);
    expect(deck.slides[0]?.html).toContain("B");
    expect(deck.slides[1]?.html).toContain("A");
    expect(deck.css).toContain("color:#fff");
  });

  it("@CORE-519 AC5 sorts slides by name when there is no deck.json", () => {
    const deck = parseDeck(
      assembleDeck([
        { name: "slides/10.html", text: "<section>ten</section>" },
        { name: "slides/2.html", text: "<section>two</section>" },
      ])
    );
    expect(deck.slides.map((s) => /ten|two/.exec(s.html)?.[0])).toEqual(["two", "ten"]);
  });

  it("@CORE-519 AC5 inlines images that sit next to the slides, in src and in url()", () => {
    const html = assembleDeck([
      { name: "deck.css", text: ".bg{background:url(/_blob/hero.png)}" },
      { name: "slides/1.html", text: '<section><img src="/_blob/hero.png"></section>' },
      { name: "hero.png", dataUrl: PNG },
    ]);
    expect(html).toContain(`src="${PNG}"`);
    expect(html).toContain(`url("${PNG}")`);
    expect(parseDeck(html).slides[0]?.html).toContain(PNG);
  });

  it("@CORE-519 AC5 takes a single finished deck as it is and rejects files without a slide", () => {
    const whole = "<style>x{}</style><section>only</section>";
    expect(assembleDeck([{ name: "deck.html", text: whole }])).toBe(whole);
    expect(() => assembleDeck([{ name: "notes.txt", text: "hi" }])).toThrow("no-slides");
  });

  it("@CORE-519 AC5 leaves an image alone when no imported file matches it", () => {
    expect(inlineImages('<img src="other.png">', new Map([["hero.png", PNG]]))).toBe('<img src="other.png">');
  });

  it("@CORE-519 AC4 tryParseDeck is null for an empty or slideless source, so the editor shows no preview", () => {
    expect(tryParseDeck("")).toBeNull();
    expect(tryParseDeck("<p>x</p>")).toBeNull();
    expect(tryParseDeck("<section>x</section>")?.slides).toHaveLength(1);
  });
});

describe("deck PDF export (CORE-519)", () => {
  it("@CORE-519 AC6 prints every slide on its own landscape page with fragments shown and no animation", () => {
    const deck = parseDeck("<style>.a{color:red}</style><section><p class='fragment'>x</p></section><section>two</section>");
    const html = buildPrintHtml(deck, "My <deck>");
    expect(html.match(/class="page"/g)).toHaveLength(2);
    expect(html).toContain("@page{size:1920px 1080px;margin:0}");
    expect(html).toContain(".fragment{opacity:1!important");
    expect(html).toContain("animation:none!important");
    expect(html).toContain("<title>My &lt;deck></title>");
    expect(html).toContain(".a{color:red}");
  });
});
