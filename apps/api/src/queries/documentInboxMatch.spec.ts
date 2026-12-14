import { describe, it, expect } from "vitest";
import { nameTokensFromFilename, rankCandidates, hasClearLeader, inboxFileRejection } from "./documentInboxMatch.js";

describe("document inbox matching rules (CORE-484)", () => {
  it("keeps name words and drops extension, digits and document-type words", () => {
    expect(nameTokensFromFilename("Wyniki_badania_Jan-Kowalski_2024-05-01.pdf")).toEqual(["Jan", "Kowalski"]);
    expect(nameTokensFromFilename("IMG_2231.HEIC")).toEqual([]);
    expect(nameTokensFromFilename("Estudio de María Pérez.pdf")).toEqual(["María", "Pérez"]);
  });

  it("ignores repeats regardless of case or accents and caps the number of words", () => {
    expect(nameTokensFromFilename("Perez pérez PEREZ.pdf")).toEqual(["Perez"]);
    expect(nameTokensFromFilename("aaa bbb ccc ddd eee.pdf")).toHaveLength(4);
  });

  it("ranks patients by how many name words hit them", () => {
    const ranked = rankCandidates(new Map([["Ana", ["p1", "p2"]], ["Smith", ["p1", "p3", "p2"]]]));
    expect(ranked[0]).toEqual({ id: "p1", hits: 2 });
    expect(ranked.map((r) => r.hits)).toEqual([2, 2, 1]);
  });

  it("a surname alone is never a clear match, a tie is never a leader, two words and a single top are", () => {
    expect(hasClearLeader([{ id: "p1", hits: 1 }])).toBe(false);
    expect(hasClearLeader([{ id: "p1", hits: 2 }, { id: "p2", hits: 2 }])).toBe(false);
    expect(hasClearLeader([{ id: "p1", hits: 2 }, { id: "p2", hits: 1 }])).toBe(true);
    expect(hasClearLeader([])).toBe(false);
  });

  it("accepts PDF, JPG, PNG and HEIC up to 10 MB and rejects the rest", () => {
    expect(inboxFileRejection("application/pdf", 10 * 1024 * 1024)).toBeNull();
    expect(inboxFileRejection("image/heic", 5)).toBeNull();
    expect(inboxFileRejection("image/gif", 5)).toBe("type");
    expect(inboxFileRejection("application/pdf", 10 * 1024 * 1024 + 1)).toBe("size");
    expect(inboxFileRejection("application/pdf", 0)).toBe("size");
  });
});
