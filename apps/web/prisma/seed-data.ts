// The demo data of the seed (#140): who exists, what they watched, who is
// friends with whom and what they said. Data only: `seed.ts` writes it.
// Everything is invented. The emails end in `.example`, a domain reserved for
// examples (RFC 2606), so they never reach a real person.
// Dates are "days ago", not fixed dates: the demo always looks recent.
// The services are not used to write this data, so it must follow their rules
// by itself: test/seed-data.test.ts checks them.
import type { ListStatus, RatingValue } from "@juno/shared";

/** The password of every demo user. Public on purpose: the seed never runs in production. */
export const DEMO_PASSWORD = "juno-demo-2026";

/** When the demo users signed up. Everything else happened after it. */
export const JOINED_DAYS_AGO = 70;

/** TMDB ids of the demo movies. Titles, posters and genres come from TMDB. */
export const MOVIES = {
  amelie: 194,
  backToTheFuture: 105,
  barbie: 346698,
  cityOfGod: 598,
  coco: 354912,
  darkKnight: 155,
  dune: 438631,
  dunePartTwo: 693134,
  fellowshipOfTheRing: 120,
  fightClub: 550,
  forrestGump: 13,
  getOut: 419430,
  godfather: 238,
  grandBudapestHotel: 120467,
  inception: 27205,
  insideOut: 150540,
  interstellar: 157336,
  jurassicPark: 329,
  laLaLand: 313369,
  lifeIsBeautiful: 637,
  lionKing: 8587,
  madMaxFuryRoad: 76341,
  matrix: 603,
  oppenheimer: 872585,
  parasite: 496243,
  pulpFiction: 680,
  shawshankRedemption: 278,
  shining: 694,
  spiritedAway: 129,
  starWars: 11,
  toyStory: 862,
  up: 14160,
  whiplash: 244786,
} as const;

export type MovieKey = keyof typeof MOVIES;

/** A movie not watched yet: it cannot have a rating. */
type PlannedMovie = { movie: MovieKey; daysAgo: number; rating?: never };

/** A movie watched, at least in part: the rating is optional. */
type SeenMovie = { movie: MovieKey; daysAgo: number; rating?: RatingValue };

type DemoLists = Record<Exclude<ListStatus, "to_be_watched">, SeenMovie[]> & {
  to_be_watched: PlannedMovie[];
};

export type DemoUsername = "demo_ana" | "demo_rui" | "demo_marta" | "demo_leo";

export type DemoUser = {
  username: DemoUsername;
  email: `${string}@juno.example`;
  name: string;
  bio: string;
  lists: DemoLists;
};

export type DemoFriendship = {
  requester: DemoUsername;
  addressee: DemoUsername;
  status: "accepted" | "pending";
  daysAgo: number;
};

/** Messages between two friends, from the oldest to the newest. */
export type DemoConversation = {
  between: [DemoUsername, DemoUsername];
  daysAgo: number;
  lines: { from: DemoUsername; content: string }[];
  /** True when the last message was not read yet. */
  lastUnread: boolean;
};

/** Ana has more than 20 watched movies, so her list has a second page. */
export const DEMO_USERS: DemoUser[] = [
  {
    username: "demo_ana",
    email: "ana@juno.example",
    name: "Ana",
    bio: "Science fiction first, everything else after.",
    lists: {
      watched: [
        { movie: "dunePartTwo", daysAgo: 1, rating: 5 },
        { movie: "dune", daysAgo: 2, rating: 5 },
        { movie: "parasite", daysAgo: 5, rating: 5 },
        { movie: "whiplash", daysAgo: 8, rating: 4 },
        { movie: "barbie", daysAgo: 9, rating: 3 },
        { movie: "oppenheimer", daysAgo: 10, rating: 4 },
        { movie: "interstellar", daysAgo: 13, rating: 5 },
        { movie: "inception", daysAgo: 16, rating: 5 },
        { movie: "matrix", daysAgo: 17, rating: 5 },
        { movie: "spiritedAway", daysAgo: 20, rating: 4 },
        { movie: "coco", daysAgo: 23 },
        { movie: "up", daysAgo: 24, rating: 4 },
        { movie: "toyStory", daysAgo: 27, rating: 4 },
        { movie: "jurassicPark", daysAgo: 30, rating: 4 },
        { movie: "backToTheFuture", daysAgo: 31, rating: 5 },
        { movie: "starWars", daysAgo: 35, rating: 4 },
        { movie: "darkKnight", daysAgo: 38, rating: 4 },
        { movie: "fightClub", daysAgo: 41 },
        { movie: "pulpFiction", daysAgo: 44, rating: 3 },
        { movie: "forrestGump", daysAgo: 48, rating: 4 },
        { movie: "amelie", daysAgo: 52, rating: 4 },
        { movie: "laLaLand", daysAgo: 55, rating: 2 },
      ],
      watching: [{ movie: "fellowshipOfTheRing", daysAgo: 0 }],
      to_be_watched: [
        { movie: "madMaxFuryRoad", daysAgo: 3 },
        { movie: "getOut", daysAgo: 6 },
        { movie: "cityOfGod", daysAgo: 12 },
      ],
      dropped: [{ movie: "shining", daysAgo: 19, rating: 2 }],
    },
  },
  {
    username: "demo_rui",
    email: "rui@juno.example",
    name: "Rui",
    bio: "Crime, drama and long Sunday movies.",
    lists: {
      watched: [
        { movie: "godfather", daysAgo: 3, rating: 5 },
        { movie: "cityOfGod", daysAgo: 7, rating: 5 },
        { movie: "pulpFiction", daysAgo: 14, rating: 5 },
        { movie: "shawshankRedemption", daysAgo: 21, rating: 5 },
        { movie: "fightClub", daysAgo: 29, rating: 4 },
        { movie: "darkKnight", daysAgo: 36, rating: 5 },
        { movie: "parasite", daysAgo: 45, rating: 4 },
        { movie: "inception", daysAgo: 53, rating: 4 },
      ],
      watching: [{ movie: "oppenheimer", daysAgo: 1, rating: 4 }],
      to_be_watched: [
        { movie: "dune", daysAgo: 2 },
        { movie: "whiplash", daysAgo: 11 },
      ],
      dropped: [{ movie: "barbie", daysAgo: 18 }],
    },
  },
  {
    username: "demo_marta",
    email: "marta@juno.example",
    name: "Marta",
    bio: "Animation is for everyone.",
    lists: {
      watched: [
        { movie: "insideOut", daysAgo: 4, rating: 5 },
        { movie: "spiritedAway", daysAgo: 11, rating: 5 },
        { movie: "coco", daysAgo: 18, rating: 5 },
        { movie: "lionKing", daysAgo: 26, rating: 4 },
        { movie: "up", daysAgo: 33, rating: 5 },
        { movie: "laLaLand", daysAgo: 40, rating: 5 },
        { movie: "grandBudapestHotel", daysAgo: 50, rating: 4 },
      ],
      watching: [{ movie: "amelie", daysAgo: 2 }],
      to_be_watched: [
        { movie: "toyStory", daysAgo: 5 },
        { movie: "lifeIsBeautiful", daysAgo: 15 },
      ],
      dropped: [{ movie: "fightClub", daysAgo: 22, rating: 1 }],
    },
  },
  {
    username: "demo_leo",
    email: "leo@juno.example",
    name: "Leo",
    bio: "New here. Tell me what to watch!",
    lists: {
      watched: [{ movie: "matrix", daysAgo: 6, rating: 4 }],
      watching: [],
      to_be_watched: [{ movie: "interstellar", daysAgo: 1 }],
      dropped: [],
    },
  },
];

/** Leo's request is pending, so Ana has one to answer during the demo. */
export const DEMO_FRIENDSHIPS: DemoFriendship[] = [
  { requester: "demo_ana", addressee: "demo_rui", status: "accepted", daysAgo: 60 },
  { requester: "demo_marta", addressee: "demo_ana", status: "accepted", daysAgo: 45 },
  { requester: "demo_rui", addressee: "demo_marta", status: "accepted", daysAgo: 30 },
  { requester: "demo_leo", addressee: "demo_ana", status: "pending", daysAgo: 1 },
];

export const DEMO_CONVERSATIONS: DemoConversation[] = [
  {
    between: ["demo_ana", "demo_rui"],
    daysAgo: 2,
    lines: [
      { from: "demo_ana", content: "I just finished Dune. You have to see it!" },
      { from: "demo_rui", content: "It's on my list. Is it as long as they say?" },
      { from: "demo_ana", content: "Yes, but you won't notice." },
      { from: "demo_rui", content: "Saturday, then. I'll bring the popcorn." },
    ],
    lastUnread: true,
  },
  {
    between: ["demo_ana", "demo_marta"],
    daysAgo: 11,
    lines: [
      { from: "demo_marta", content: "Spirited Away again. Still perfect." },
      { from: "demo_ana", content: "I gave it 4 stars, don't be angry." },
      { from: "demo_marta", content: "Only 4?!" },
    ],
    lastUnread: false,
  },
];
