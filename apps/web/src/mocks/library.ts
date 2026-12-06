// My lists for the /lists page (#92) and the sidebar counts, until the lists
// routes exist (#158). Only src/lib/api/ imports this file (D-11).
// To be watched has more than 20 movies, so its second page can be tested.

import type { ListItem, ListStatus, RatingValue } from "@juno/shared";

import { mockListItems } from "./movies";

type Row = [title: string, year: number, rating?: RatingValue];

const rows: Record<ListStatus, Row[]> = {
  watching: [
    ["Dune: Part Two", 2024],
    ["Perfect Days", 2023],
    ["The Zone of Interest", 2023],
  ],
  to_be_watched: [
    ["Aftersun", 2022],
    ["The Holdovers", 2023],
    ["Poor Things", 2023],
    ["Oppenheimer", 2023],
    ["Killers of the Flower Moon", 2023],
    ["Drive My Car", 2021],
    ["The Worst Person in the World", 2021],
    ["Portrait of a Lady on Fire", 2019],
    ["Parasite", 2019],
    ["Roma", 2018],
    ["Burning", 2018],
    ["Shoplifters", 2018],
    ["Phantom Thread", 2017],
    ["Call Me by Your Name", 2017],
    ["Moonlight", 2016],
    ["Arrival", 2016],
    ["Paterson", 2016],
    ["Carol", 2015],
    ["Mad Max: Fury Road", 2015],
    ["Ida", 2013],
    ["Her", 2013],
    ["Before Midnight", 2013],
    ["The Master", 2012],
  ],
  watched: [
    ["Spirited Away", 2001, 5],
    ["In the Mood for Love", 2000, 5],
    ["Amélie", 2001, 4],
    ["Mulholland Drive", 2001, 4],
    ["City of God", 2002, 5],
    ["Lost in Translation", 2003, 4],
    ["Eternal Sunshine of the Spotless Mind", 2004, 5],
    ["Pan's Labyrinth", 2006, 4],
    ["There Will Be Blood", 2007],
    ["WALL·E", 2008, 4],
    ["The Social Network", 2010, 3],
    ["Drive", 2011, 3],
    ["A Separation", 2011, 5],
    ["Whiplash", 2014, 4],
    ["Lady Bird", 2017],
  ],
  dropped: [["Tenet", 2020, 2]],
};

let nextId = 1_000_100;
let minutesAgo = 60;

function toItem(status: ListStatus, [title, year, rating]: Row): ListItem {
  minutesAgo += 97;
  return {
    tmdbId: nextId++,
    title,
    posterPath: null,
    backdropPath: null,
    releaseDate: `${year}-01-01`,
    genreIds: [],
    runtimeMinutes: null,
    status,
    watchedAt: null,
    updatedAt: new Date(Date.UTC(2026, 11, 3) - minutesAgo * 60_000).toISOString(),
    myRating: rating ?? null,
  };
}

// The movies of the design system demo, plus the ones above.
export const mockLibrary: ListItem[] = [
  ...mockListItems,
  ...(Object.keys(rows) as ListStatus[]).flatMap((status) => rows[status].map((row) => toItem(status, row))),
];
