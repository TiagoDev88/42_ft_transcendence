// Reads the JSON body of a request.
// Returns the body, or a Response with the error (auth D-2) that the route sends back.
export async function readJsonBody(request: Request): Promise<unknown> {
  // A form from another site cannot send application/json (login CSRF).
  const type = request.headers.get("content-type")?.toLowerCase() ?? "";
  if (!type.startsWith("application/json")) {
    return Response.json({ errors: { "_": "Unsupported media type" } }, { status: 415 });
  }

  // A body that is not JSON: 400.
  try {
    return await request.json();
  } catch {
    return Response.json({ errors: { "_": "Invalid JSON" } }, { status: 400 });
  }
}
