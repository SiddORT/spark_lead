// One draft per tab. Never restore another account's data or send the
// storage envelope to the create endpoint.
const pageKey = 'slh_new_lead_draft';
export const drawerKey = 'slh_new_lead_drawer';

export function clearAllLeadDrafts() {
  clearLeadDraft();
  clearLeadDraft(drawerKey);
}

export function clearLeadDraft(key = pageKey) {
  try { sessionStorage.removeItem(key); } catch { /* storage unavailable */ }
}

export function readLeadDraft(userId: string, defaults: Record<string, unknown>, key = pageKey) {
  if (!userId) return;
  try {
    if (key === pageKey && sessionStorage.getItem('slh_duplicate_lead')) return;
    const raw = sessionStorage.getItem(key);
    if (!raw) return;
    const saved = JSON.parse(raw);
    if (saved.userId !== userId) return clearLeadDraft(key);
    const fields = { ...defaults };
    for (const name of Object.keys(fields)) {
      const value = saved.fields[name];
      if (Array.isArray(fields[name])) {
        if (Array.isArray(value) && value.every(id => typeof id === 'string')) fields[name] = value;
      } else if (typeof value === 'string') fields[name] = value;
    }
    const requestId = typeof saved.requestId === "string" &&
      /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(saved.requestId)
      ? saved.requestId as string : undefined;
    return { fields, duplicate: saved.duplicate === true, requestId };
  } catch { clearLeadDraft(key); }
}

export function saveLeadDraft(userId: string, fields: Record<string, unknown>, duplicate: boolean, key = pageKey, requestId?: string) {
  if (!userId) return;
  try { sessionStorage.setItem(key, JSON.stringify({ userId, fields, duplicate, requestId })); }
  catch { clearLeadDraft(key); }
}
