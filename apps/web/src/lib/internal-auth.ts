import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { INTERNAL_API_SECRET_HEADER } from "@juno/shared";

// sha256 gives 32 bytes for any input, so timingSafeEqual never throws
// and the secret's length is not revealed.
function sha256(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

export function hasInternalSecret(request: Request): boolean {
  const expected = process.env.INTERNAL_API_SECRET;
  if (!expected) {
    console.error("INTERNAL_API_SECRET is required to check internal requests");
    return false;
  }

  const provided = request.headers.get(INTERNAL_API_SECRET_HEADER);
  if (!provided) {
    return false;
  }

  return timingSafeEqual(sha256(expected), sha256(provided));
}
