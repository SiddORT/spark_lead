type LeadState = { pipelineStatusId?: string | null; statusName?: string | null; statusIsWon?: boolean; statusIsLost?: boolean; outcome?: string | null };
// The list joins configured statuses. Preserve the existing Dashboard fallback
// only when the status reference is absent or cannot be resolved.
const configured = (l: LeadState) => l.pipelineStatusId != null && l.statusName != null;
export const isWon = (l: LeadState) => l.statusIsWon === true || (!configured(l) && l.outcome === 'closed');
export const isLost = (l: LeadState) => l.statusIsLost === true || (!configured(l) && l.outcome === 'lost');
