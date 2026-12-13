// The user's time zone (#62): stats count weeks and days in it. The browser
// sends its IANA name (Intl.DateTimeFormat().resolvedOptions().timeZone) in
// the TIME_ZONE_COOKIE cookie, or an API client in ?tz=. Not a secret: it is
// only validated, never trusted. PostgreSQL gets it as a bound parameter.

export const TIME_ZONE_COOKIE = "juno_tz";

// Letters first, then letters, digits and _ + - /: "Europe/Lisbon",
// "America/Argentina/Buenos_Aires", "Etc/GMT+3", "UTC". Excludes raw offsets
// like "+01:00", which PostgreSQL reads with the opposite sign (POSIX).
const NAME = /^[A-Za-z][A-Za-z0-9_+\-/]{0,63}$/;

/** The time zone if it is a valid IANA name, otherwise "UTC". */
export function resolveTimeZone(value: string | null | undefined): string {
  if (!value || !NAME.test(value)) return "UTC";
  try {
    // Throws RangeError for a name the runtime does not know. The name is
    // returned as given: ICU would rename some (Buenos_Aires), and the
    // response should echo what the client sent.
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return value;
  } catch {
    return "UTC";
  }
}
