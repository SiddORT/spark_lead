import test from "node:test";
import assert from "node:assert/strict";
import {
  clearAllLeadDrafts,
  clearLeadDraft,
  drawerKey,
  readLeadDraft,
  saveLeadDraft,
} from "./new-lead-draft";

test("lead drafts survive reload separately and never cross accounts", () => {
  const original = Object.getOwnPropertyDescriptor(
    globalThis,
    "sessionStorage",
  );
  const store = new Map<string, string>();
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: {
      getItem: store.get.bind(store),
      setItem: store.set.bind(store),
      removeItem: store.delete.bind(store),
    },
  });
  try {
    const defaults = { leadName: "", companyIds: [] };
    const requestId = crypto.randomUUID();
    saveLeadDraft("first", { leadName: "Page" }, true, undefined, requestId);
    assert.equal(readLeadDraft("first", defaults)?.requestId, requestId);
    assert.equal(readLeadDraft("first", defaults)?.fields.requestId, undefined);
    saveLeadDraft(
      "first",
      { leadName: "Quick", companyIds: ["test"], extra: "not a field" },
      false,
      drawerKey,
    );
    assert.deepEqual(readLeadDraft("first", defaults, drawerKey)?.fields, {
      leadName: "Quick",
      companyIds: ["test"],
    });
    clearLeadDraft(drawerKey);
    assert.equal(readLeadDraft("first", defaults, drawerKey), undefined);
    assert.equal(readLeadDraft("first", defaults)?.fields.leadName, "Page");
    saveLeadDraft("first", { leadName: "Private" }, false, drawerKey);
    assert.equal(readLeadDraft("second", defaults, drawerKey), undefined);
    store.set(drawerKey, "invalid JSON");
    assert.equal(readLeadDraft("first", defaults, drawerKey), undefined);
    saveLeadDraft("first", defaults, false, drawerKey);
    clearAllLeadDrafts();
    assert.equal(store.size, 0);
  } finally {
    if (original) Object.defineProperty(globalThis, "sessionStorage", original);
    else Reflect.deleteProperty(globalThis, "sessionStorage");
  }
});
