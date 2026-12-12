"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  createApiKeySchema,
  FORM_ERROR_KEY,
  MAX_API_KEYS,
  type ApiKeySummary,
  type CreateApiKeyInput,
  type CreatedApiKey,
} from "@juno/shared";
import { Copy, KeyRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Modal, ModalClose } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { createApiKey, revokeApiKey } from "@/lib/api/api-key-actions";

const AT_LIMIT = "Revoke a key to create a new one.";

// Dates of the list. UTC, so the server and the browser write the same text.
const date = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

// API keys (#199, screens.md): create a key, see it once, list and revoke
// my keys. The list comes from the server; after a change, refresh() reads it again.
export function ApiKeys({ keys }: { keys: ApiKeySummary[] }) {
  const [created, setCreated] = useState<CreatedApiKey | null>(null);

  return (
    <>
      <CreateKeyForm atLimit={keys.length >= MAX_API_KEYS} onCreated={setCreated} />

      {keys.length === 0 ? (
        <EmptyState icon={KeyRound} headingLevel={3} title="No API keys yet" text="Create one to use the Public API." />
      ) : (
        <ul aria-label="My API keys" className="flex flex-col divide-y divide-border">
          {keys.map((key) => (
            <li key={key.id}>
              <KeyRow apiKey={key} />
            </li>
          ))}
        </ul>
      )}

      {created && <ShowOnce created={created} onDone={() => setCreated(null)} />}
    </>
  );
}

function CreateKeyForm({ atLimit, onCreated }: { atLimit: boolean; onCreated: (key: CreatedApiKey) => void }) {
  const router = useRouter();
  const toast = useToast();
  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CreateApiKeyInput>({ resolver: zodResolver(createApiKeySchema), defaultValues: { name: "" } });

  async function onSubmit(values: CreateApiKeyInput) {
    const result = await createApiKey(values);
    if (!result.ok) {
      if (result.errors.name) return setError("name", { message: result.errors.name }, { shouldFocus: true });
      // 409 says the same as the hint under the button.
      return toast({ variant: "error", title: result.errors[FORM_ERROR_KEY] ?? "Something went wrong" });
    }
    reset();
    onCreated(result.data);
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-2">
      <div className="flex flex-col gap-3 md:flex-row md:items-start">
        <Input
          label="Key name"
          placeholder="My script"
          maxLength={40}
          autoComplete="off"
          {...register("name")}
          error={errors.name?.message}
          disabled={atLimit}
          className="md:flex-1"
        />
        <Button type="submit" loading={isSubmitting} disabled={atLimit} className="w-full md:mt-6 md:w-auto">
          Create key
        </Button>
      </div>
      {atLimit && <p className="text-xs text-text-subtle">{AT_LIMIT}</p>}
    </form>
  );
}

// The full key, once (the server never sends it again). It closes only with
// "I've copied it", so a click outside or Esc does not lose it by accident.
function ShowOnce({ created, onDone }: { created: CreatedApiKey; onDone: () => void }) {
  const toast = useToast();

  async function copy() {
    try {
      await navigator.clipboard.writeText(created.key);
      toast({ variant: "success", title: "Key copied" });
    } catch {
      toast({ variant: "error", title: "Could not copy", description: "Select the key and copy it by hand." });
    }
  }

  return (
    <Modal
      open
      dismissible={false}
      onOpenChange={(open) => !open && onDone()}
      title={`Your key "${created.name}"`}
      description="Copy it now. You won't be able to see it again."
      actions={
        <>
          <Button variant="outline" onClick={copy} className="gap-2">
            <Copy aria-hidden="true" size={16} strokeWidth={1.5} />
            Copy
          </Button>
          <ModalClose asChild>
            <Button autoFocus>I&apos;ve copied it</Button>
          </ModalClose>
        </>
      }
    >
      <code className="block rounded-md border border-border bg-surface-alt p-3 font-mono text-sm break-all select-all">
        {created.key}
      </code>
    </Modal>
  );
}

function KeyRow({ apiKey }: { apiKey: ApiKeySummary }) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  async function onRevoke() {
    setBusy(true);
    const result = await revokeApiKey(apiKey.id);
    setBusy(false);
    // 404: already revoked (another tab). The row should go all the same.
    if (!result.ok && !result.errors.id) {
      return toast({ variant: "error", title: result.errors[FORM_ERROR_KEY] ?? "Something went wrong" });
    }
    setOpen(false);
    toast({ variant: "success", title: `${apiKey.name} was revoked` });
    router.refresh();
  }

  return (
    <article className="flex flex-col gap-3 py-4 md:flex-row md:items-center md:gap-4">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <h3 className="truncate font-sans text-base font-semibold">{apiKey.name}</h3>
        <p className="font-mono text-sm text-text-muted">{apiKey.prefix}…</p>
        <p className="text-xs text-text-subtle">
          Created {date.format(new Date(apiKey.createdAt))} · Last used{" "}
          {apiKey.lastUsedAt ? date.format(new Date(apiKey.lastUsedAt)) : "Never"}
        </p>
      </div>
      <Modal
        open={open}
        onOpenChange={setOpen}
        trigger={
          <Button variant="outline" size="sm" className="self-start md:self-center">
            Revoke
          </Button>
        }
        title={`Revoke ${apiKey.name}?`}
        description="Apps using this key will stop working. This can't be undone."
        actions={
          <>
            <ModalClose asChild>
              <Button variant="outline">Cancel</Button>
            </ModalClose>
            <Button variant="danger" onClick={onRevoke} loading={busy}>
              Revoke
            </Button>
          </>
        }
      />
    </article>
  );
}
