import "server-only";
import {
  INTERNAL_API_SECRET_HEADER,
  internalEventSchema,
  type InternalEventName,
  type InternalEventPayload,
} from "@juno/shared";

const REALTIME_EVENTS_URL = "http://realtime:4000/internal/events";
const DELIVERY_TIMEOUT_MS = 1_000;

export async function emitEvent<K extends InternalEventName>(
  type: K,
  payload: InternalEventPayload<K>,
  recipients: readonly string[],
): Promise<void> {
  const parsedEvent = internalEventSchema.safeParse({ type, payload, recipients });
  if (!parsedEvent.success) {
    console.error(`Realtime event ${type} failed validation:`, parsedEvent.error);
    return;
  }
  if (parsedEvent.data.recipients.length === 0) {
    return;
  }

  const internalApiSecret = process.env.INTERNAL_API_SECRET;
  if (!internalApiSecret) {
    console.error("INTERNAL_API_SECRET is required to emit realtime events");
    return;
  }

  let response: Response;
  try {
    response = await fetch(REALTIME_EVENTS_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        [INTERNAL_API_SECRET_HEADER]: internalApiSecret,
      },
      body: JSON.stringify(parsedEvent.data),
      signal: AbortSignal.timeout(DELIVERY_TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (error) {
    console.error(`Realtime event delivery failed for ${type}:`, error);
    return;
  }

  if (response.status !== 204) {
    console.error(
      `Realtime event delivery failed for ${type}: unexpected status ${response.status}`,
    );
  }
}
