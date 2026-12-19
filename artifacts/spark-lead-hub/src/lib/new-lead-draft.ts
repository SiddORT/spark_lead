// One draft per tab. Never restore another account's data or send the
// storage envelope to the create endpoint.
const key = 'slh_new_lead_draft';

export function clearLeadDraft() {
  try { sessionStorage.removeItem(key); } catch { /* storage unavailable */ }
}

export function readLeadDraft(userId: string, defaults: Record<string, unknown>) {
  if (!userId) return;
  try {
    if (sessionStorage.getItem('slh_duplicate_lead')) return;
    const raw = sessionStorage.getItem(key);
    if (!raw) return;
    const saved = JSON.parse(raw);
    if (saved.userId !== userId) return clearLeadDraft();
    const fields = { ...defaults };
    for (const name of Object.keys(fields)) {
      const value = saved.fields[name];
      if (Array.isArray(fields[name])) {
        if (Array.isArray(value) && value.every(id => typeof id === 'string')) fields[name] = value;
      } else if (typeof value === 'string') fields[name] = value;
    }
    return { fields, duplicate: saved.duplicate === true };
  } catch { clearLeadDraft(); }
}

export function saveLeadDraft(userId: string, fields: Record<string, unknown>, duplicate: boolean) {
  if (!userId) return;
  try { sessionStorage.setItem(key, JSON.stringify({ userId, fields, duplicate })); }
  catch { clearLeadDraft(); }
}
