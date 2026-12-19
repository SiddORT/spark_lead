export function responseMessage(status: number, data: unknown, action = 'perform this action') {
  if (status === 401) return 'Your session has expired. Please sign in again.';
  if (status === 403) return `You do not have permission to ${action}.`;
  if (status >= 500) return 'Something went wrong. Please try again.';
  const body = data as {message?:unknown; error?:unknown} | null;
  const detail = body?.message ?? body?.error;
  if (typeof detail === 'string' && detail.length <= 240 && !/\n|SQL|constraint|stack|exception|<html|query:|postgres|drizzle|syntax error|^error:/i.test(detail)) return detail;
  if (status === 409) return 'This record changed or is already in use. Refresh and try again.';
  if (status === 404) return 'This record is no longer available.';
  return 'Check the entered details and try again.';
}

export function failureMessage(error: unknown, action?: string) {
  if (error instanceof TypeError) return 'Unable to connect. Please check your connection and try again.';
  const err = error as {status?: number; data?: unknown};
  return responseMessage(err?.status ?? 500, err?.data, action);
}
