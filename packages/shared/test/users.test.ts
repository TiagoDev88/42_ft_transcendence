import assert from "node:assert/strict";
import { test } from "node:test";
import { toApiErrors } from "../src/errors.js";
import { updateProfileSchema } from "../src/users.js";

// The message the form and the route show for one field (D-2: the first one).
function errorFor(field: "name" | "bio", value: unknown): string | undefined {
  const result = updateProfileSchema.safeParse({ [field]: value });
  return result.success ? undefined : toApiErrors(result.error).errors[field];
}

test("an empty body is valid and changes nothing", () => {
  assert.deepEqual(updateProfileSchema.parse({}), {});
});

test("name is trimmed", () => {
  assert.equal(updateProfileSchema.parse({ name: "  Tiago  " }).name, "Tiago");
});

test("name rejects empty, only spaces and more than 50 characters", () => {
  for (const name of ["", "   ", "a".repeat(51)]) {
    assert.equal(updateProfileSchema.safeParse({ name }).success, false);
  }
});

// #200, Gabriel's review of #190. Every character is written as an escape, so
// the invisible ones can be seen in this file.
test("name: the cases from the review are rejected", () => {
  assert.equal(errorFor("name", "\u200B"), "Use at least one visible character"); // looks empty
  assert.equal(errorFor("name", "a\u202Egnp.exe"), "Remove hidden or control characters"); // shown as "aexe.png"
  assert.equal(errorFor("name", "a\nb"), "Remove hidden or control characters");
});

test("name rejects every bidi control (U+202A-202E, U+2066-2069)", () => {
  for (const code of [0x202a, 0x202b, 0x202c, 0x202d, 0x202e, 0x2066, 0x2067, 0x2068, 0x2069]) {
    const name = `Ana${String.fromCodePoint(code)}Silva`;
    assert.equal(errorFor("name", name), "Remove hidden or control characters", code.toString(16));
  }
});

test("name rejects control characters (\\p{Cc}) in the middle", () => {
  for (const name of ["a\tb", "a\rb", "a\u0000b", "a\u001Bb", "a\u007Fb", "a\u0085b"]) {
    assert.equal(errorFor("name", name), "Remove hidden or control characters", JSON.stringify(name));
  }
});

test("name rejects half an emoji (lone surrogate)", () => {
  assert.equal(errorFor("name", "Ana\uD83D"), "Remove hidden or control characters");
  assert.equal(errorFor("name", "\uDC69Ana"), "Remove hidden or control characters");
});

test("name needs at least one visible character", () => {
  // Zero width space, word joiner, zero width joiner, Hangul filler, Braille blank, soft hyphen.
  for (const name of ["\u200B\u200B", "\u2060", "\u200D", "\u3164", "\u2800", "\u00AD", "\u200B \u200B"]) {
    assert.equal(errorFor("name", name), "Use at least one visible character", JSON.stringify(name));
  }
});

test("name: only spaces or empty keeps the length message", () => {
  assert.equal(errorFor("name", ""), "Between 1 and 50 characters");
  assert.equal(errorFor("name", "   "), "Between 1 and 50 characters");
  assert.equal(errorFor("name", "\n"), "Between 1 and 50 characters"); // trimmed away
});

test("name accepts emoji joined with ZWJ (U+200D)", () => {
  for (const name of [
    "Ana \u{1F469}\u200D\u{1F4BB}", // woman technologist
    "\u{1F468}\u200D\u{1F469}\u200D\u{1F467}", // family, only emoji
    "\u{1F3F3}\uFE0F\u200D\u{1F308}", // rainbow flag (with a variation selector)
    "\u{1F1F5}\u{1F1F9}", // flag of Portugal
    "1\uFE0F\u20E3", // keycap 1
  ]) {
    assert.equal(updateProfileSchema.safeParse({ name }).success, true, JSON.stringify(name));
  }
});

test("name accepts normal names with accents and other scripts", () => {
  for (const name of ["João Gonçalves", "Ana-Sofia D'Ávila", "Zoë", "Øyvind", "李小龙", "محمد", "Ana\u200BSilva", "X Æ A-12"]) {
    assert.equal(updateProfileSchema.parse({ name }).name, name, name);
  }
});

test("name: the 50 character limit still counts after the new checks", () => {
  assert.equal(updateProfileSchema.safeParse({ name: "a".repeat(50) }).success, true);
  assert.equal(errorFor("name", "a".repeat(51)), "Between 1 and 50 characters");
});

test("bio accepts line breaks", () => {
  assert.equal(updateProfileSchema.parse({ bio: "Line 1\nLine 2\n\nLine 4" }).bio, "Line 1\nLine 2\n\nLine 4");
});

test("bio rejects bidi controls and other control characters", () => {
  for (const bio of ["a\u202Egnp.exe", "a\u2066b", "a\tb", "a\rb", "a\r\nb", "a\u0000b", "a\uD83D"]) {
    assert.equal(errorFor("bio", bio), "Remove hidden or control characters", JSON.stringify(bio));
  }
});

test("bio accepts emoji joined with ZWJ", () => {
  const bio = "I code \u{1F469}\u200D\u{1F4BB}";
  assert.equal(updateProfileSchema.parse({ bio }).bio, bio);
});

test("a bio with nothing visible becomes null", () => {
  for (const bio of ["\n\n", " \n ", "\u200B", "\u200B\n\u2060", "\u3164"]) {
    assert.equal(updateProfileSchema.parse({ bio }).bio, null, JSON.stringify(bio));
  }
});

test("username uses the sign up rule", () => {
  assert.equal(updateProfileSchema.safeParse({ username: "tiago_m" }).success, true);
  for (const username of ["ab", "Tiago", "tiago-m", "a".repeat(21)]) {
    assert.equal(updateProfileSchema.safeParse({ username }).success, false);
  }
});

test("an empty bio becomes null", () => {
  assert.equal(updateProfileSchema.parse({ bio: "" }).bio, null);
});

test("a bio of only spaces becomes null", () => {
  assert.equal(updateProfileSchema.parse({ bio: "   " }).bio, null);
});

test("bio is trimmed", () => {
  assert.equal(updateProfileSchema.parse({ bio: "  Hi  " }).bio, "Hi");
});

test("bio null is accepted (removes the bio)", () => {
  assert.equal(updateProfileSchema.parse({ bio: null }).bio, null);
});

test("bio accepts 160 characters and rejects 161", () => {
  assert.equal(updateProfileSchema.safeParse({ bio: "a".repeat(160) }).success, true);
  assert.equal(updateProfileSchema.safeParse({ bio: "a".repeat(161) }).success, false);
});

test("errors use the contract messages", () => {
  // toApiErrors keeps the first message of each field, as the routes answer.
  const result = updateProfileSchema.safeParse({ name: "", bio: "a".repeat(161) });
  if (result.success) assert.fail("expected the body to be invalid");
  assert.deepEqual(toApiErrors(result.error), {
    errors: { name: "Between 1 and 50 characters", bio: "At most 160 characters" },
  });
});
