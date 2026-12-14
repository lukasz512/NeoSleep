import { describe, it, expect } from "vitest";
import { advance, formatClock, isHtmlDeckUrl, parseDeck } from "./htmlDeck";

const DECK = `<!doctype html><html><head><style>section{color:red} .x{background:url(https://evil.test/a.png)}</style></head><body>
<section id="a"><h1>One</h1><ul><li class="fragment">a</li><li class="fragment">b</li></ul><aside>Say hello</aside></section>
<section id="b"><h1>Two</h1><aside>Second note</aside></section>
</body></html>`;

describe("htmlDeck", () => {
  it("@CORE-500 AC1 slides are the top-level sections, with fragments counted and notes split off", () => {
    const deck = parseDeck(DECK);
    expect(deck.slides).toHaveLength(2);
    expect(deck.slides[0].fragments).toBe(2);
    expect(deck.slides[0].notes).toBe("Say hello");
    expect(deck.slides[0].html).not.toContain("Say hello");
    expect(deck.slides[1].fragments).toBe(0);
  });

  it("@CORE-500 AC1 Next reveals fragments first, then the next slide; Back mirrors it onto a fully revealed slide", () => {
    const fragments = [2, 0, 1];
    let pos = { slide: 0, step: 0 };
    pos = advance(pos, 1, fragments);
    expect(pos).toEqual({ slide: 0, step: 1 });
    pos = advance(pos, 1, fragments);
    expect(pos).toEqual({ slide: 0, step: 2 });
    pos = advance(pos, 1, fragments);
    expect(pos).toEqual({ slide: 1, step: 0 });
    pos = advance(pos, -1, fragments);
    expect(pos).toEqual({ slide: 0, step: 2 });
    pos = advance(pos, -1, fragments);
    expect(pos).toEqual({ slide: 0, step: 1 });
  });

  it("@CORE-500 AC1 stepping stops at both ends of the deck", () => {
    const fragments = [0, 1];
    expect(advance({ slide: 0, step: 0 }, -1, fragments)).toEqual({ slide: 0, step: 0 });
    expect(advance({ slide: 1, step: 1 }, 1, fragments)).toEqual({ slide: 1, step: 1 });
  });

  it("@CORE-500 AC1 an HTML deck is recognised by its file path, ignoring the query", () => {
    expect(isHtmlDeckUrl("https://files.test/deck.html?x=1")).toBe(true);
    expect(isHtmlDeckUrl("https://files.test/deck.PDF")).toBe(false);
  });

  it("@CORE-500 AC2 the speaker timer reads mm:ss", () => {
    expect(formatClock(0)).toBe("00:00");
    expect(formatClock(75.9)).toBe("01:15");
  });

  it("@CORE-500 AC2 notes never stay in the slide the audience sees", () => {
    const deck = parseDeck(DECK);
    expect(deck.slides.every((s) => !s.html.includes("<aside"))).toBe(true);
  });

  it("@CORE-500 AC7 script, event handlers and external URLs are stripped", () => {
    const deck = parseDeck(
      `<section><script>alert(1)</script><img src="https://evil.test/x.png" onerror="alert(1)"><a href="javascript:alert(1)">x</a><p style="background:url(//evil.test/y)">ok</p></section>`
    );
    const html = deck.slides[0].html;
    expect(html).not.toContain("<script");
    expect(html).not.toContain("onerror");
    expect(html).not.toContain("evil.test");
    expect(html).not.toContain("javascript:");
    expect(html).toContain("ok");
  });

  it("@CORE-500 AC7 deck CSS loses external url() and @import", () => {
    const deck = parseDeck(`<style>@import url(https://evil.test/a.css); .x{background:url(https://evil.test/a.png)} .y{background:url(data:image/png;base64,AAAA)}</style><section>x</section>`);
    expect(deck.css).not.toContain("evil.test");
    expect(deck.css).toContain("data:image/png");
  });
});
