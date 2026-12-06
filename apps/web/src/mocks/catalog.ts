// The TMDB catalog for Discover (#95) until the catalog routes exist (#13,
// #158). Only src/lib/api/ imports this file (D-11). The movies of my lists
// keep their ids, list and rating; the others are in no list, so "Add to
// list" can be tried. Years, genres and scores are close to TMDB's, not exact.

import type { Genre, MovieSummary } from "@juno/shared";

import { mockLibrary } from "./library";

// TMDB's 19 movie genres (GET /genre/movie/list).
export const mockGenres: Genre[] = [
  { id: 28, name: "Action" },
  { id: 12, name: "Adventure" },
  { id: 16, name: "Animation" },
  { id: 35, name: "Comedy" },
  { id: 80, name: "Crime" },
  { id: 99, name: "Documentary" },
  { id: 18, name: "Drama" },
  { id: 10751, name: "Family" },
  { id: 14, name: "Fantasy" },
  { id: 36, name: "History" },
  { id: 27, name: "Horror" },
  { id: 10402, name: "Music" },
  { id: 9648, name: "Mystery" },
  { id: 10749, name: "Romance" },
  { id: 878, name: "Science Fiction" },
  { id: 10770, name: "TV Movie" },
  { id: 53, name: "Thriller" },
  { id: 10752, name: "War" },
  { id: 37, name: "Western" },
];

type Row = [title: string, year: number, genreIds: number[], voteAverage: number];

// Most popular first: the order of "Popular" and of search results.
const rows: Row[] = [
  ["Dune: Part Two", 2024, [878, 12], 8.1],
  ["Oppenheimer", 2023, [18, 36], 8.1],
  ["Inception", 2010, [28, 878, 80], 8.4],
  ["Flow", 2024, [16, 12, 14], 8.2],
  ["The Substance", 2024, [27, 878], 7.1],
  ["Poor Things", 2023, [878, 10749, 35], 7.7],
  ["Parasite", 2019, [35, 53, 18], 8.5],
  ["Anora", 2024, [10749, 35, 18], 7.0],
  ["Conclave", 2024, [18, 9648, 53], 7.2],
  ["Nosferatu", 2024, [27, 14, 18], 6.7],
  ["Tenet", 2020, [28, 53, 878], 7.2],
  ["Spirited Away", 2001, [16, 10751, 14], 8.5],
  ["Mad Max: Fury Road", 2015, [28, 12, 878], 7.6],
  ["Killers of the Flower Moon", 2023, [80, 18, 36], 7.5],
  ["Coco", 2017, [10751, 16, 10402], 8.2],
  ["Get Out", 2017, [27, 9648, 53], 7.6],
  ["Arrival", 2016, [878, 18, 9648], 7.6],
  ["Whiplash", 2014, [18, 10402], 8.4],
  ["Her", 2013, [10749, 878, 18], 7.9],
  ["The Holdovers", 2023, [35, 18], 7.7],
  ["Past Lives", 2023, [18, 10749], 7.8],
  ["Anatomy of a Fall", 2023, [53, 18, 9648], 7.7],
  ["Hereditary", 2018, [27, 9648, 53], 7.3],
  ["Paddington 2", 2017, [12, 35, 10751], 7.6],
  ["WALL·E", 2008, [16, 10751, 878], 8.1],
  ["The Social Network", 2010, [18], 7.4],
  ["Eternal Sunshine of the Spotless Mind", 2004, [878, 18, 10749], 8.1],
  ["Call Me by Your Name", 2017, [10749, 18], 8.1],
  ["Pan's Labyrinth", 2006, [14, 18, 10752], 7.8],
  ["Aftersun", 2022, [18], 7.7],
  ["The Zone of Interest", 2023, [36, 18, 10752], 7.1],
  ["Drive", 2011, [18, 53, 80], 7.6],
  ["Amélie", 2001, [35, 10749], 7.9],
  ["City of God", 2002, [18, 80], 8.4],
  ["There Will Be Blood", 2007, [18], 8.1],
  ["Robot Dreams", 2023, [16, 35, 18], 7.9],
  ["Lady Bird", 2017, [35, 18], 7.3],
  ["Moonlight", 2016, [18], 7.4],
  ["Portrait of a Lady on Fire", 2019, [18, 10749, 36], 8.1],
  ["Shoplifters", 2018, [18, 80], 7.9],
  ["Perfect Days", 2023, [18], 7.8],
  ["Lost in Translation", 2003, [18, 35, 10749], 7.4],
  ["Mulholland Drive", 2001, [53, 18, 9648], 7.8],
  ["In the Mood for Love", 2000, [18, 10749], 8.1],
  ["Drive My Car", 2021, [18], 7.5],
  ["The Worst Person in the World", 2021, [35, 18, 10749], 7.3],
  ["Roma", 2018, [18], 7.6],
  ["Burning", 2018, [9648, 18, 53], 7.4],
  ["Phantom Thread", 2017, [18, 10749], 7.3],
  ["Paterson", 2016, [18, 35, 10749], 7.1],
  ["Carol", 2015, [10749, 18], 7.2],
  ["A Separation", 2011, [18], 7.9],
  ["Before Midnight", 2013, [10749, 18], 7.7],
  ["Ida", 2013, [18], 7.2],
  ["The Master", 2012, [18], 7.1],
  ["Fails on save", 2024, [99], 5.1],
];

let nextId = 1_000_500;

// Same order as rows: index 0 is the most popular.
export const mockCatalog: MovieSummary[] = rows.map(([title, year, genreIds, voteAverage]) => {
  const mine = mockLibrary.find((m) => m.title === title);
  return {
    tmdbId: mine?.tmdbId ?? nextId++,
    title,
    posterPath: mine?.posterPath ?? null,
    releaseDate: mine?.releaseDate ?? `${year}-01-01`,
    genreIds,
    voteAverage,
    myStatus: mine?.status ?? null,
    myRating: mine?.myRating ?? null,
  };
});
