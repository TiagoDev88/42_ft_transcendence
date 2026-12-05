import { UserX } from "lucide-react";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

// /users/<a username nobody has> (#97).
export default function ProfileNotFound() {
  return (
    <div className="flex flex-1 items-center justify-center py-16">
      <EmptyState
        icon={UserX}
        title="User not found"
        text="Nobody on JUNO has this username, or the link is wrong."
        className="w-full max-w-lg"
        action={
          <Link href="/friends" className={buttonVariants()}>
            Go to friends
          </Link>
        }
      />
    </div>
  );
}
