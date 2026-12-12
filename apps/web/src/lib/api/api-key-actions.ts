import type { CreateApiKeyInput, CreatedApiKey } from "@juno/shared";

import { callApi, jsonInit, type ApiCallResult } from "@/lib/api/client-fetch";

// API keys page (#199): the routes of docs/api/api_key_routes.md (#44),
// called from the browser with the session cookie. The list is read on the
// server (page.tsx); these change it.

// 201 with the full key, the only time it is sent. 409 at 5 keys.
export function createApiKey(input: CreateApiKeyInput): Promise<ApiCallResult<CreatedApiKey>> {
  return callApi("/api/me/api-keys", jsonInit("POST", input));
}

// 204. 404 when the key is already gone (revoked in another tab).
export function revokeApiKey(id: number): Promise<ApiCallResult> {
  return callApi(`/api/me/api-keys/${id}`, { method: "DELETE" });
}
