// Origin headers contain an authority only. Reject paths, credentials, lists and
// URL parser shortcuts before normalizing case and default ports.
function canonical(origin: string) {
  if (!/^https?:\/\/(?:[a-z0-9.-]+|\[::1\])(?::[0-9]{1,5})?$/i.test(origin))
    return null;
  try {
    return new URL(origin).origin;
  } catch {
    return null;
  }
}

export function originPolicy(env: NodeJS.ProcessEnv) {
  const trusted = new Set(["https://leads.officerepo.com"]);
  const frontend = canonical((env.FRONTEND_URL ?? "").replace(/\/$/, ""));
  if (frontend?.startsWith("https://")) trusted.add(frontend);
  if (env.REPLIT_DEPLOYMENT === "1")
    trusted.add("https://spark-lead-hub.replit.app");
  for (const host of [
    env.REPLIT_DEV_DOMAIN,
    ...(env.REPLIT_DOMAINS ?? "").split(","),
  ]) {
    if (!host) continue;
    const domain = canonical(`https://${host.trim()}`);
    if (domain) trusted.add(domain);
  }
  if (env.NODE_ENV === "development") {
    for (const host of ["localhost", "127.0.0.1", "[::1]"]) {
      for (const port of [3000, 5173, 23779]) {
        for (const scheme of ["http", "https"])
          trusted.add(`${scheme}://${host}:${port}`);
      }
    }
  }
  return (origin: string) => {
    const normalized = canonical(origin);
    return normalized !== null && trusted.has(normalized);
  };
}
