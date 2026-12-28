// Research tickets CORE-704 and CORE-705: the decision record and the pilot explainer exist.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const root = new URL("../../", import.meta.url);
const read = (p) => readFileSync(new URL(p, root), "utf8");

test("@CORE-704 AC1 the record lists decisions D1 to D5", () => {
  const md = read("docs/stories/CORE-704-web-nuxt-seo-tracking.md");
  for (const d of ["D1", "D2", "D3", "D4", "D5"]) assert.match(md, new RegExp(`- ${d} `));
});

test("@CORE-704 AC2 the record names the four follow-up tickets", () => {
  const md = read("docs/stories/CORE-704-web-nuxt-seo-tracking.md");
  const follow = md.split("## Follow-up tickets")[1] ?? "";
  for (const n of ["1.", "2.", "3.", "4."]) assert.ok(follow.includes(n));
});

test("@CORE-705 AC1 the pilot has the same steps in EN and PL", () => {
  const html = read("docs/explainers/apnea-airflow-pilot.html");
  const en = html.split("pl:{")[0].split("steps:[")[1].match(/\{h:/g)?.length;
  const pl = html.split("pl:{")[1].split("steps:[")[1].match(/\{h:/g)?.length;
  assert.equal(en, 5);
  assert.equal(pl, en);
});

test("@CORE-705 AC2 the pilot respects reduced motion and is marked as a draft", () => {
  const html = read("docs/explainers/apnea-airflow-pilot.html");
  assert.match(html, /prefers-reduced-motion: reduce/);
  assert.match(html, /Draft for review/);
  assert.match(html, /Wersja robocza/);
});
