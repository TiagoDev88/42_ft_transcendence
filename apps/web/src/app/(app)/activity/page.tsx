import { Activity as ActivityIcon, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { ActivityFeed } from "@/components/features/activity-feed";
import { OnlineFriends } from "@/components/features/online-friends";
import { buttonVariants } from "@/components/ui/button";
import { Panel } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { SectionHeader } from "@/components/ui/section-header";
import { getActivity } from "@/lib/api/activity";
import { listFriends } from "@/lib/api/friends";
import { requirePageUser } from "@/lib/api/require-user";

export const metadata: Metadata = { title: "Activity · JUNO" };

// How many activities the page keeps: the route's maximum (GET /api/activity).
const FEED_LIMIT = 50;

// Activity (#100, screens.md): what my friends add, watch and rate, live, and
// who is online now. Lists and ratings only read the database, so the page
// calls the services directly; the feed then follows activity:new (#99).
export default async function ActivityPage() {
  // Every private page checks the session itself (docs/auth/protecting_routes.md).
  const me = await requirePageUser();
  const [{ friends }, { activities }] = await Promise.all([
    listFriends(me.id),
    getActivity(me.id, { since: undefined, limit: FEED_LIMIT }),
  ]);

  const goToFriends = (
    <Link href="/friends" className={buttonVariants()}>
      Go to friends
    </Link>
  );

  return (
    <div className="flex flex-col gap-6 md:gap-8">
      <SectionHeader as="h1" eyebrow="Friends" title="Activity" />

      {friends.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No activity yet"
          text="Add friends to see what they watch."
          action={goToFriends}
        />
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-[1fr_18rem]">
          <Panel titleId="feed-title" title="Latest">
            <ActivityFeed
              initial={activities}
              limit={FEED_LIMIT}
              empty={
                <EmptyState
                  icon={ActivityIcon}
                  headingLevel={3}
                  title="Nothing new yet"
                  text="When your friends add, watch or rate a movie, it shows up here right away."
                />
              }
            />
          </Panel>

          <Panel titleId="online-title" title="Online now">
            <OnlineFriends friends={friends} />
          </Panel>
        </div>
      )}
    </div>
  );
}
