export type FriendshipStatus = "none" | "request_sent" | "request_received" | "friends";

export type UserProfile = {
  id: string;
  username: string;
  name: string;
  image: string | null;
  bio: string | null;
  createdAt: string;
  isMe: boolean;
  stats: {
    lists: {
      to_be_watched: number;
      watching: number;
      watched: number;
      dropped: number;
    };
    friends: number;
    averageRating: number | null;
  };
  friendship: {
    status: FriendshipStatus;
    requestId: number | null;
  } | null;
};
