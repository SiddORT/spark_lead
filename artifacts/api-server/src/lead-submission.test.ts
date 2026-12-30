import { test } from "node:test";
import assert from "node:assert/strict";
import { originPolicy } from "./lib/cors-policy";
import { parseNewLead } from "./lib/new-lead";

const production = "https://leads.officerepo.com";
test("allow only normalized trusted origins, never a suffix or arbitrary port", () => {
  const allow = originPolicy({
    NODE_ENV: "production",
    FRONTEND_URL: production + "/",
  });
  assert.ok(allow(production));
  assert.ok(allow(production.toUpperCase() + ":443"));
  for (const source of [
    "null",
    "http://leads.officerepo.com",
    production + ":444",
    production + "/path",
    production + ".example.org",
    production + "@localhost",
    "https://other.replit.dev",
    "https://other.replit.app",
    "http://localhost:5173",
  ]) {
    assert.equal(allow(source), false, source);
  }
});
test("local development and preview hosts are explicitly scoped", () => {
  const allow = originPolicy({
    NODE_ENV: "development",
    REPLIT_DEV_DOMAIN: "test.replit.dev",
  });
  assert.ok(allow("http://localhost:5173"));
  assert.ok(allow("https://127.0.0.1:3000"));
  assert.ok(allow("https://test.replit.dev"));
  assert.ok(!allow("https://other.replit.dev"));
});
test("lead input keeps zero, removes blank options and rejects malformed values", () => {
  const lead = parseNewLead({
    leadName: " Test ",
    dealValue: 0,
    leadType: "",
    serviceId: "",
    followUpDate: "2028-02-29",
  });
  assert.equal(lead.leadName, "Test");
  assert.equal(lead.dealValue, "0");
  assert.equal(lead.serviceId, null);
  assert.equal(lead.leadType, null);
  for (const input of [
    { leadName: " " },
    { followUpDate: "2026-02-29" },
    { serviceId: "bad" },
    { companyIds: "bad" },
    { companyIds: ["bad"] },
  ]) {
    assert.throws(() => parseNewLead({ leadName: "Test", ...input }));
  }
});
