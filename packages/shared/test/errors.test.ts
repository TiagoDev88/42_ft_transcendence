import assert from "node:assert/strict";
import { test } from "node:test";
import * as z from "zod";
import { signUpFormSchema, signUpSchema } from "../src/auth.js";
import { toApiErrors } from "../src/errors.js";

const validSignUp = { username: "tiago_88", email: "tiago@example.com", password: "password123" };

test("one message per field, under the field name", () => {
  const result = signUpSchema.safeParse({ ...validSignUp, email: "tiago", password: "123" });
  assert.equal(result.success, false);
  assert.deepEqual(toApiErrors(result.error!), {
    errors: { email: "Enter a valid email", password: "At least 8 characters" },
  });
});

test("keeps only the first message when a field breaks two rules", () => {
  // "b" is too short AND breaks the regex: the form shows one line only
  const schema = z.object({
    code: z.string().min(3, { error: "Too short" }).regex(/^a+$/, { error: "Only a" }),
  });
  const result = schema.safeParse({ code: "b" });
  assert.equal(result.error?.issues.length, 2);
  assert.deepEqual(toApiErrors(result.error!), { errors: { code: "Too short" } });
});

test("the password mismatch goes under confirmPassword", () => {
  const result = signUpFormSchema.safeParse({ ...validSignUp, confirmPassword: "other" });
  assert.deepEqual(toApiErrors(result.error!), {
    errors: { confirmPassword: "Passwords don't match" },
  });
});

test("an error with no field goes under \"_\"", () => {
  const result = z.string({ error: "Send a JSON object" }).safeParse(42);
  assert.deepEqual(toApiErrors(result.error!), { errors: { _: "Send a JSON object" } });
});
