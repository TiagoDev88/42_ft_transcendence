import * as z from "zod";

// Turns a Zod error into the error body every route returns (auth D-2):
// { "errors": { "<field>": "<message>" } }, with "_" for errors that belong to no field.
// The shape is the same as ApiErrors in http.ts (#161); it will use that type once #161 is merged.

/** Key for an error that belongs to no field. The frontend shows it in a toast. */
export const FORM_ERROR_KEY = "_";

/**
 * One message per field: the first one, because a form shows a single line under each input.
 * Usage on the server: `if (!result.success) return Response.json(toApiErrors(result.error), { status: 400 })`.
 */
export function toApiErrors(error: z.ZodError): { errors: Record<string, string> } {
  const { formErrors, fieldErrors } = z.flattenError(error);
  const errors: Record<string, string> = {};

  for (const [field, messages] of Object.entries(fieldErrors) as [string, string[] | undefined][]) {
    const first = messages?.[0];
    if (first) errors[field] = first;
  }
  const formError = formErrors[0];
  if (formError) errors[FORM_ERROR_KEY] = formError;

  return { errors };
}
