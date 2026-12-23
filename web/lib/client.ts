export class ApiError extends Error {
  constructor(public status: number, message: string, public fields: Record<string, string> = {}) {
    super(message);
  }
}

/** Calls the API from the browser. Throws an ApiError whose message can be shown to the user. */
export async function api<T = { ok: true }>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const isForm = body instanceof FormData;
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: body && !isForm ? { 'content-type': 'application/json' } : undefined,
      body: isForm ? body : body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'No connection. Check your internet and try again.');
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) throw new ApiError(res.status, data?.error ?? 'The server is not answering. Please try again.', data?.fields);
  return data;
}

export const problem = (error: unknown) => (error instanceof ApiError ? error.message : 'Something went wrong. Please try again.');
