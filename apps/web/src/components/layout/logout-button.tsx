"use client";

import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { IconButton } from "@/components/ui/icon-button";
import { useToast } from "@/components/ui/toast";
import { signOut } from "@/lib/api/auth";

// Ends the session and goes to the log in page (#87). onDone closes the
// mobile drawer first, so it is not open when the user comes back.
export function LogoutButton({ onDone }: { onDone?: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, setPending] = useState(false);

  async function logout() {
    setPending(true);
    const result = await signOut();
    // Next.js keeps this page alive in the background, so reset the button
    // even on success, or it stays disabled when the user comes back.
    setPending(false);
    if (result.ok) {
      onDone?.();
      router.replace("/login");
      // Drop the pages kept in the background, which still show the old user.
      router.refresh();
      toast({ title: "You are logged out" });
    } else {
      toast({ variant: "error", title: "Could not log out", description: "Try again." });
    }
  }

  return (
    <IconButton aria-label="Log out" size="sm" onClick={logout} disabled={pending}>
      <LogOut aria-hidden="true" size={20} strokeWidth={1.5} />
    </IconButton>
  );
}
