import { FORM_ERROR_KEY } from "@juno/shared";

// One call from the browser to our /api routes, with the session cookie.
// Every error comes back as { errors: { field: message } } (D-2), "_" when it
// belongs to no field; the forms show it under the field or in a toast.

export type ApiCallResult<T = undefined> = { ok: true; data: T } | { ok: false; errors: Record<string, string> };

const OFFLINE = { [FORM_ERROR_KEY]: "No connection. Check your internet and try again" };
const LOGGED_OUT = { [FORM_ERROR_KEY]: "Your session ended. Log in again" };
const UNKNOWN = { [FORM_ERROR_KEY]: "Something went wrong" };

export async function callApi<T = undefined>(path: string, init: RequestInit): Promise<ApiCallResult<T>> {
  let response: Response;
  try {
    response = await fetch(path, { ...init, cache: "no-store" });
  } catch {
    return { ok: false, errors: OFFLINE };
  }
  if (response.status === 401) return { ok: false, errors: LOGGED_OUT };
  const body: unknown = response.status === 204 ? undefined : await response.json().catch(() => undefined);
  if (response.ok) return { ok: true, data: body as T };
  const errors = (body as { errors?: Record<string, string> } | undefined)?.errors;
  return { ok: false, errors: errors && Object.keys(errors).length > 0 ? errors : UNKNOWN };
}

// A JSON request: method, header and body.
export function jsonInit(method: string, body: unknown): RequestInit {
  return { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) };
}
