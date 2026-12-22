import assert from "node:assert/strict";
import test from "node:test";
import { getMe, setAuthTokenGetter, setUnauthorizedHandler } from "@workspace/api-client-react";
import { createSignOut, signOutNotice } from "./session-sign-out";

test("manual sign-out never includes a click event in the redirect", () => {
  const redirects: string[] = [];
  const tokenRef: { current: string | null } = { current: "first" };
  const signOut = createSignOut(tokenRef, () => {
    tokenRef.current = null;
  }, (path) => redirects.push(path));
  signOut();
  tokenRef.current = "second";
  const manual: () => void = signOut;
  const onClick: (event: Event) => void = manual;
  onClick(new Event("click"));
  assert.deepEqual(redirects, ["/auth", "/auth"]);
});

test("late /api/auth/me 401s preserve inactivity, but a new session can expire", async (t) => {
  const tokenRef: { current: string | null } = { current: "first" };
  const redirects: string[] = [];
  const signOut = createSignOut(tokenRef, () => {
    tokenRef.current = null;
  }, (path) => redirects.push(path));
  const notice = () => signOutNotice(new URL(redirects.at(-1)!, "https://example.test").search);

  setAuthTokenGetter(() => tokenRef.current);
  setUnauthorizedHandler(() => signOut("expired"));
  t.after(() => {
    setUnauthorizedHandler(null);
    setAuthTokenGetter(null);
  });

  const started = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    assert.equal(url, "/api/auth/me");
    assert.equal(new Headers(init.headers).get("Authorization"),
      tokenRef.current ? `Bearer ${tokenRef.current}` : null);
    started.resolve();
    await release.promise;
    return Response.json({ message: "Unauthorized" }, { status: 401 });
  });

  const pending = getMe();
  await started.promise;
  signOut("inactivity");
  release.resolve();
  await assert.rejects(pending, { status: 401 });
  await assert.rejects(getMe(), { status: 401 });
  assert.deepEqual(redirects, ["/auth?reason=inactivity"]);
  assert.match(notice()!, /15 minutes of inactivity/);

  tokenRef.current = "second";
  await assert.rejects(getMe(), { status: 401 });
  assert.equal(tokenRef.current, null);
  assert.equal(redirects.at(-1), "/auth?reason=expired");
  assert.match(notice()!, /Your session expired/);
});
