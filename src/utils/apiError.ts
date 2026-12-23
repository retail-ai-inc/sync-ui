interface ErrorBody {
  errorMessage?: unknown;
  message?: unknown;
}

// Umi rejects business failures with the response body on the error. For
// HTTP failures Axios keeps the body under response.data.
export function apiErrorMessage(error: unknown): string | undefined {
  if (!error || typeof error !== 'object') return;
  const { response, data } = error as { response?: { data?: ErrorBody }; data?: ErrorBody };
  const body = response?.data ?? data;
  for (const detail of [body?.errorMessage, body?.message]) {
    if (typeof detail === 'string' && detail.trim()) return detail;
  }
  if (error instanceof Error && error.name === 'BizError' && error.message) return error.message;
}
