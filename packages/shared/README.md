# @juno/shared

Contracts shared by `apps/web` and `apps/realtime`: types, constants and validation schemas.
Changes here affect both services, so they need a Tech Lead review.

## Validation (Zod)

Each rule is written once, here, and used by the form and by the route handler (auth D-2).

| File | What it has |
|---|---|
| `src/auth.ts` | `signUpSchema`, `signUpFormSchema`, `signInSchema`, `usernameSchema` |
| `src/errors.ts` | `toApiErrors`: Zod error → `{ "errors": { "<field>": "<message>" } }` |

### In a route handler (backend)

The server **always** validates, even if the form already did. Use `safeParse`, never trust the body.

```ts
import { signUpSchema, toApiErrors } from "@juno/shared";

export async function POST(request: Request) {
  const result = signUpSchema.safeParse(await request.json().catch(() => null));
  if (!result.success) {
    return Response.json(toApiErrors(result.error), { status: 400 });
  }
  const { username, email, password } = result.data; // typed and clean (unknown keys removed)
  // ...
}
```

### In a form (frontend)

Validate the same schema before sending, and show each message under its input.
`signUpFormSchema` adds `confirmPassword`, which is checked in the browser and never sent.

```ts
import { signUpFormSchema, toApiErrors, type SignUpFormInput } from "@juno/shared";

const result = signUpFormSchema.safeParse(values);
if (!result.success) {
  setErrors(toApiErrors(result.error).errors); // { email: "Enter a valid email", ... }
  return;
}
```

The server answers errors with the same shape, so one piece of code shows both.

### Error format

- One message per field, the first rule that failed.
- Key `"_"` for an error that belongs to no field (for example "Wrong email or password"); the frontend shows it in a toast.
- 400 for invalid input, 409 for a conflict (under the field in conflict, for example `username`).

### Adding a schema

1. Write it in the file of its domain (`auth.ts`, `lists.ts`...) and export the type with `z.infer`.
2. Export the file in `src/index.ts`.
3. Add tests in `test/`: one valid case, and one test per rule that changes only one field.
4. Run `npm test -w @juno/shared` and `npm run build -w @juno/shared`.
