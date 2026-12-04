import type { FriendRelationship } from "./friends.js";

export type FriendshipStatus = FriendRelationship["status"];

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
  friendship: FriendRelationship | null;
};
