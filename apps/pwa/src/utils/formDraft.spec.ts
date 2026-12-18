import { afterEach, describe, expect, it, vi } from "vitest";
import {
  FORM_DRAFT_TTL_MS,
  clearAllFormDrafts,
  clearFormDraft,
  formDraftKey,
  loadFormDraft,
  purgeExpiredFormDrafts,
  saveFormDraft,
} from "./formDraft";

afterEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.restoreAllMocks();
});

describe("formDraft", () => {
  it("@CORE-563 AC1 a saved draft comes back with the typed values", () => {
    const key = formDraftKey("u1", "leads.add", null);
    saveFormDraft("local", key, { firstName: "Ana", city: "Lodz" });
    expect(loadFormDraft("local", key)?.values).toEqual({ firstName: "Ana", city: "Lodz" });
  });

  it("@CORE-563 AC2 clearing removes it, and an empty set of changes is not a draft", () => {
    const key = formDraftKey("u1", "leads.add", null);
    saveFormDraft("local", key, { firstName: "Ana" });
    clearFormDraft("local", key);
    expect(loadFormDraft("local", key)).toBeNull();
    saveFormDraft("local", key, { firstName: "Ana" });
    saveFormDraft("local", key, {});
    expect(localStorage.getItem(key)).toBeNull();
  });

  it("@CORE-563 AC3 session scope never touches local storage", () => {
    const key = formDraftKey("u1", "patients.add", null);
    saveFormDraft("session", key, { firstName: "Ana" });
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.getItem(key)).not.toBeNull();
    expect(loadFormDraft("local", key)).toBeNull();
  });

  it("@CORE-563 AC4 sign-out clears every draft in both scopes and leaves other keys alone", () => {
    saveFormDraft("local", formDraftKey("u1", "leads.add"), { a: 1 });
    saveFormDraft("session", formDraftKey("u1", "patients.add"), { a: 1 });
    localStorage.setItem("app-settings", "{}");
    clearAllFormDrafts();
    expect(localStorage.length).toBe(1);
    expect(sessionStorage.length).toBe(0);
  });

  it("@CORE-563 AC4 another user's draft is never offered", () => {
    saveFormDraft("local", formDraftKey("u1", "leads.add"), { a: 1 });
    expect(loadFormDraft("local", formDraftKey("u2", "leads.add"))).toBeNull();
  });

  it("@CORE-563 AC5 a record's draft is offered only for that record", () => {
    saveFormDraft("local", formDraftKey("u1", "leads.edit", "r1"), { a: 1 });
    expect(loadFormDraft("local", formDraftKey("u1", "leads.edit", "r2"))).toBeNull();
    expect(loadFormDraft("local", formDraftKey("u1", "leads.edit", null))).toBeNull();
    expect(loadFormDraft("local", formDraftKey("u1", "leads.edit", "r1"))).not.toBeNull();
  });

  it("a draft older than 7 days is not offered and is purged", () => {
    const key = formDraftKey("u1", "leads.add");
    saveFormDraft("local", key, { a: 1 }, 1000);
    expect(loadFormDraft("local", key, 1000 + FORM_DRAFT_TTL_MS - 1)).not.toBeNull();
    purgeExpiredFormDrafts(1000 + FORM_DRAFT_TTL_MS);
    expect(localStorage.getItem(key)).toBeNull();
  });

  it("blocked or full storage is ignored", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });
    expect(() => saveFormDraft("local", formDraftKey("u1", "x"), { a: 1 })).not.toThrow();
    vi.restoreAllMocks();
    localStorage.setItem(formDraftKey("u1", "bad"), "{not json");
    expect(loadFormDraft("local", formDraftKey("u1", "bad"))).toBeNull();
  });
});
