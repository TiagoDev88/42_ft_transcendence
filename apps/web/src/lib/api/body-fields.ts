// The fields of a JSON body, to validate them together with the path
// parameters (#206, #207). `readJsonBody` returns `unknown`: the JSON can be
// an object, but also an array, a string, a number or null.

/**
 * Keeps a JSON body only when it is an object.
 * @param body - What `readJsonBody` returned (not a Response).
 * @returns The body when it is a JSON object; `{}` for an array, text, a
 * number or null, so the validation then reports the missing fields.
 */
export function bodyFields(body: unknown): object {
  return typeof body === "object" && body !== null && !Array.isArray(body) ? body : {};
}
