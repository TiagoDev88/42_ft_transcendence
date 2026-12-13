"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

// Reloads the status data every `seconds` without reloading the page. The
// browser sends the Basic credentials again by itself (same realm).
export function AutoRefresh({ seconds }: { seconds: number }) {
  const router = useRouter();
  useEffect(() => {
    const id = setInterval(() => router.refresh(), seconds * 1000);
    return () => clearInterval(id);
  }, [router, seconds]);
  return null;
}
