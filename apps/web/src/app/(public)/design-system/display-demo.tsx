"use client";

import { Clock, Eye, Film, ListPlus, Star, Users } from "lucide-react";
import { useState } from "react";

import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, Panel } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Modal, ModalClose } from "@/components/ui/modal";
import { OnlineDot } from "@/components/ui/online-dot";
import { SectionHeader } from "@/components/ui/section-header";
import { Skeleton, SkeletonPoster, SkeletonRow } from "@/components/ui/skeleton";
import { StatTile } from "@/components/ui/stat-tile";
import { StatusBadge, type ListStatus } from "@/components/ui/status-badge";
import { useToast } from "@/components/ui/toast";

import { DemoBlock } from "./demo-block";

const statuses: ListStatus[] = ["to_be_watched", "watching", "watched", "dropped"];

export function DisplayDemo() {
  const toast = useToast();
  const [open, setOpen] = useState(false);

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <DemoBlock title="SectionHeader" rule="Eyebrow + serif title on every page and section; the link is optional.">
        <SectionHeader eyebrow="My lists" title="Watching" action={{ href: "/lists", label: "Browse" }} />
        <SectionHeader as="h1" title="Friends" description="12 friends · 4 online now" />
      </DemoBlock>

      <DemoBlock title="Card and Panel" rule="Card groups content. Interactive when the whole card is a link. Panel adds a title and an action.">
        <div className="grid gap-3 sm:grid-cols-2">
          <Card>Default card</Card>
          <Card variant="interactive" tabIndex={0}>
            Interactive card (hover me)
          </Card>
        </div>
        <Panel title="Recent ratings" headingLevel={3} action={<a href="#">View all</a>}>
          <p className="text-text-muted">Panel body.</p>
        </Panel>
      </DemoBlock>

      <DemoBlock title="StatusBadge and Badge" rule="StatusBadge always writes the list name. Badge accent only for something new.">
        <div className="flex flex-wrap gap-2">
          {statuses.map((s) => (
            <StatusBadge key={s} status={s} />
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge>148</Badge>
          <Badge variant="accent">
            3<span className="sr-only"> unread messages</span>
          </Badge>
          <Badge variant="accent">New</Badge>
        </div>
      </DemoBlock>

      <DemoBlock title="Avatar and OnlineDot" rule="Initials when there is no picture. The dot is decorative: write the status next to it.">
        <div className="flex flex-wrap items-end gap-3">
          <Avatar name="Maya Chen" size="xs" />
          <Avatar name="Maya Chen" size="sm" status="online" ringClassName="ring-surface" />
          <Avatar name="Leo Martins" size="md" status="offline" ringClassName="ring-surface" />
          <Avatar name="Ana Ribeiro" size="lg" status="online" ringClassName="ring-surface" />
          <Avatar name="Rita" size="xl" />
        </div>
        <div className="flex items-center gap-4 text-sm text-text-muted">
          <span className="flex items-center gap-2">
            <OnlineDot status="online" ringClassName="ring-surface" /> Online
          </span>
          <span className="flex items-center gap-2">
            <OnlineDot status="offline" ringClassName="ring-surface" /> Last seen 2 h ago
          </span>
        </div>
      </DemoBlock>

      <DemoBlock title="StatTile" rule="One number and what it means. Use it in rows of 2 to 4.">
        <div className="grid grid-cols-2 gap-3">
          <StatTile icon={Eye} value="148" label="Movies watched" sublabel="+4 this month" />
          <StatTile icon={Clock} value="296" label="Hours watched" />
          <StatTile icon={ListPlus} value="38" label="To be watched" />
          <StatTile icon={Star} value="3.9" label="Average rating" />
        </div>
      </DemoBlock>

      <DemoBlock title="Skeleton" rule="Same size as the content it replaces. No pulse with reduced motion.">
        <div className="grid grid-cols-3 gap-3">
          <SkeletonPoster />
          <SkeletonPoster />
          <SkeletonPoster />
        </div>
        <SkeletonRow />
        <Skeleton className="h-3 w-2/3" />
      </DemoBlock>

      <DemoBlock title="Modal" rule="Confirm destructive actions. Focus stays inside; Esc and Cancel close it.">
        <div>
          <Modal
            open={open}
            onOpenChange={setOpen}
            trigger={<Button variant="danger">Remove friend</Button>}
            title="Remove Leo from your friends?"
            description="You will stop seeing each other's activity and the chat will close. You can send a new request later."
            actions={
              <>
                <ModalClose asChild>
                  <Button variant="outline">Cancel</Button>
                </ModalClose>
                <Button
                  variant="danger"
                  onClick={() => {
                    setOpen(false);
                    toast({ variant: "success", title: "Leo was removed from your friends" });
                  }}
                >
                  Remove friend
                </Button>
              </>
            }
          />
        </div>
      </DemoBlock>

      <DemoBlock title="Toast" rule="After an action. Success and info close after 5 s, errors after 8 s; hovering or focusing one pauses it.">
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() =>
              toast({
                variant: "success",
                title: "Added to Watching",
                description: "Anatomy of a Fall",
                action: { label: "Undo", onClick: () => toast({ title: "Removed from Watching" }) },
              })
            }
          >
            Success
          </Button>
          <Button
            variant="outline"
            onClick={() =>
              toast({
                variant: "error",
                title: "Could not save your rating",
                description: "Check your connection and try again.",
              })
            }
          >
            Error
          </Button>
          <Button
            variant="outline"
            onClick={() => toast({ title: "Reconnecting…", description: "Live activity will catch up on its own." })}
          >
            Info
          </Button>
        </div>
      </DemoBlock>

      <DemoBlock title="EmptyState" rule="Instead of an empty list. Says what to do next.">
        <EmptyState
          icon={Film}
          headingLevel={3}
          title="Start your library"
          text="Find a movie and add it to one of your lists."
          action={<Button>Discover movies</Button>}
        />
        <EmptyState icon={Users} headingLevel={3} title="No pending requests" text="You're all caught up." />
      </DemoBlock>
    </div>
  );
}
