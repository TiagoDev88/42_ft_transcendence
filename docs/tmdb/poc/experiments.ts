// TMDB proof of concept (issue #33): one scenario per group of questions.
// Run one scenario:  node --env-file=.env docs/tmdb/poc/experiments.ts <scenario>
// Run all of them:   node --env-file=.env docs/tmdb/poc/experiments.ts all
// Scenarios: config, search, sorts, details, errors

import { tmdbGet, TmdbError, stats, resetStats } from './tmdb.ts';

function show(label: string, value: unknown): void {
  console.log(`\n--- ${label}`);
  console.log(JSON.stringify(value, null, 2));
}

function ms(value: number): string {
  return `${Math.round(value)} ms`;
}

// A1-A5, C12: image sizes and the two genre lists.
async function config(): Promise<void> {
  const configuration = await tmdbGet('/configuration');
  show('Image configuration', {
    secure_base_url: configuration.images.secure_base_url,
    poster_sizes: configuration.images.poster_sizes,
  });

  const movieGenres = (await tmdbGet('/genre/movie/list', { language: 'en-US' })).genres;
  const tvGenres = (await tmdbGet('/genre/tv/list', { language: 'en-US' })).genres;
  const movieIds = new Set(movieGenres.map((g: any) => g.id));
  const tvIds = new Set(tvGenres.map((g: any) => g.id));

  show('Genre counts', { movie: movieGenres.length, tv: tvGenres.length });
  show('Genres in both lists', movieGenres.filter((g: any) => tvIds.has(g.id)));
  show('Movie-only genres', movieGenres.filter((g: any) => !tvIds.has(g.id)));
  show('TV-only genres', tvGenres.filter((g: any) => !movieIds.has(g.id)));
}

function summary(page: any, nameField: string, dateField: string) {
  return {
    page: page.page,
    total_pages: page.total_pages,
    total_results: page.total_results,
    results_on_page: page.results.length,
    first_results: page.results.slice(0, 5).map((r: any) => ({
      id: r.id,
      media_type: r.media_type,
      name: r[nameField] ?? r.name ?? r.title,
      date: r[dateField],
      genre_ids: r.genre_ids,
      vote_average: r.vote_average,
      vote_count: r.vote_count,
    })),
  };
}

// B6-B10: what search and discover accept, and how to combine text with filters.
async function search(): Promise<void> {
  const text = await tmdbGet('/search/movie', { query: 'batman' });
  show('search/movie "batman"', summary(text, 'title', 'release_date'));

  const textYear = await tmdbGet('/search/movie', { query: 'batman', primary_release_year: 2022 });
  show('search/movie "batman" + primary_release_year=2022', summary(textYear, 'title', 'release_date'));

  // Unsupported parameters are expected to be ignored: totals stay the same.
  const textGenre = await tmdbGet('/search/movie', { query: 'batman', with_genres: 16 });
  const textSort = await tmdbGet('/search/movie', { query: 'batman', sort_by: 'vote_average.desc' });
  show('search/movie ignores with_genres and sort_by?', {
    plain_total: text.total_results,
    with_genres_total: textGenre.total_results,
    first_id_plain: text.results[0]?.id,
    first_id_with_sort: textSort.results[0]?.id,
  });

  const multi = await tmdbGet('/search/multi', { query: 'batman' });
  const mediaTypes: Record<string, number> = {};
  for (const r of multi.results) mediaTypes[r.media_type] = (mediaTypes[r.media_type] ?? 0) + 1;
  show('search/multi "batman": media types on page 1', mediaTypes);

  const discoverMovie = await tmdbGet('/discover/movie', {
    with_genres: 28,
    primary_release_year: 2020,
    'vote_average.gte': 7,
    'vote_count.gte': 100,
    sort_by: 'vote_average.desc',
  });
  show('discover/movie action, 2020, rating >= 7, sorted by rating', summary(discoverMovie, 'title', 'release_date'));

  // Does discover accept text? If "query" is ignored, the totals are equal.
  const discoverPlain = await tmdbGet('/discover/movie', { with_genres: 28 });
  const discoverQuery = await tmdbGet('/discover/movie', { with_genres: 28, query: 'batman' });
  show('discover/movie ignores query?', {
    without_query_total: discoverPlain.total_results,
    with_query_total: discoverQuery.total_results,
  });

  const discoverTv = await tmdbGet('/discover/tv', {
    with_genres: 18,
    first_air_date_year: 2019,
    sort_by: 'name.asc',
  });
  show('discover/tv drama, 2019, sorted by name', summary(discoverTv, 'name', 'first_air_date'));

  // Option (a): text search, then genre filter applied by us on each page.
  const pages = [1, 2, 3];
  const kept = [];
  for (const p of pages) {
    const page = await tmdbGet('/search/movie', { query: 'batman', page: p });
    kept.push(page.results.filter((r: any) => r.genre_ids.includes(16)).length);
  }
  show('Option (a): "batman" + animation filtered locally, kept per page of 20', kept);

  // Pagination limit.
  const lastPage = await tmdbGet('/discover/movie', { page: 500 });
  show('discover/movie page 500', { page: lastPage.page, results: lastPage.results.length, total_pages: lastPage.total_pages });
  try {
    await tmdbGet('/discover/movie', { page: 501 });
    show('discover/movie page 501', 'accepted');
  } catch (error) {
    show('discover/movie page 501', error instanceof TmdbError ? error.message : String(error));
  }
}

// The three sort orders of the Explore page, with and without protections.
// Prints only the top 5 of each, to compare them side by side.
async function sorts(): Promise<void> {
  const today = new Date().toISOString().slice(0, 10); // e.g. "2026-11-14"

  const top5 = (page: any) =>
    page.results.slice(0, 5).map((r: any) => ({
      title: r.title,
      date: r.release_date,
      vote_average: r.vote_average,
      vote_count: r.vote_count,
    }));

  const cases: Array<[string, Record<string, string | number>]> = [
    ['Most recent, no protection', { sort_by: 'primary_release_date.desc' }],
    ['Most recent, released only + at least 50 votes', {
      sort_by: 'primary_release_date.desc',
      'primary_release_date.lte': today,
      'vote_count.gte': 50,
    }],
    ['Most popular', { sort_by: 'popularity.desc' }],
    ['Top rated, no protection', { sort_by: 'vote_average.desc' }],
    ['Top rated, at least 200 votes', { sort_by: 'vote_average.desc', 'vote_count.gte': 200 }],
    ['Top rated, at least 1000 votes', { sort_by: 'vote_average.desc', 'vote_count.gte': 1000 }],
  ];

  for (const [label, params] of cases) {
    const page = await tmdbGet('/discover/movie', { ...params, with_genres: 35 }); // 35 = Comedy
    show(`${label} (Comedy, ${page.total_results} results)`, top5(page));
  }
}

// Shape that matches our Title table (docs/database/er_diagram_mvp.md).
// TMDB's empty values (0, "") become null, as the backend will do on upsert.
function toTitle(raw: any) {
  return {
    tmdb_id: raw.id,
    name: raw.title,
    poster_path: raw.poster_path || null,
    release_date: raw.release_date || null,
    runtime_minutes: raw.runtime || null,
    genres: raw.genres.map((g: any) => g.id),
  };
}

// C11, C17: a movie normalized to our Title, empty fields, missing translations.
async function details(): Promise<void> {
  // 1. A well-known movie: does it fill every Title column?
  const movie = await tmdbGet('/movie/27205', { language: 'en-US', append_to_response: 'credits' });
  show('Movie 27205 normalized', toTitle(movie));
  show('Movie 27205 extras for the title page (not stored)', {
    overview_length: movie.overview?.length,
    cast_count: movie.credits?.cast?.length,
    first_cast: movie.credits?.cast?.slice(0, 3).map((c: any) => c.name),
  });

  // 2. Obscure and announced movies: which Title columns come back empty?
  // The newest entries in discover are often announced films with little data.
  const newest = await tmdbGet('/discover/movie', { sort_by: 'primary_release_date.desc' });
  const sample = newest.results.slice(0, 10);
  const full = [];
  for (const r of sample) full.push(await tmdbGet(`/movie/${r.id}`, { language: 'en-US' }));
  const isEmpty = (v: unknown) => v == null || v === '' || v === 0;
  show('10 newest movies: how many have each field empty', {
    poster_path: full.filter((m) => isEmpty(m.poster_path)).length,
    release_date: full.filter((m) => isEmpty(m.release_date)).length,
    runtime: full.filter((m) => isEmpty(m.runtime)).length,
    genres: full.filter((m) => m.genres.length === 0).length,
    overview: full.filter((m) => isEmpty(m.overview)).length,
    example: toTitle(full[0]),
  });

  // 3. Missing translation: does TMDB fall back to English or return empty text?
  const pt = await tmdbGet('/movie/27205', { language: 'pt-PT' });
  const ptObscure = await tmdbGet(`/movie/${full[0].id}`, { language: 'pt-PT' });
  show('Translations in pt-PT', {
    famous: { title: pt.title, original_title: pt.original_title, overview_length: pt.overview?.length },
    obscure: { title: ptObscure.title, original_title: ptObscure.original_title, overview_length: ptObscure.overview?.length },
  });
}

// D20: what errors look like.
async function errors(): Promise<void> {
  try {
    await tmdbGet('/movie/0');
  } catch (error) {
    show('Unknown id', error instanceof TmdbError ? { status: error.status, message: error.message } : String(error));
  }
  try {
    await tmdbGet('/configuration', {}, 'invalid-token');
  } catch (error) {
    show('Invalid token', error instanceof TmdbError ? { status: error.status, message: error.message } : String(error));
  }
}

const scenarios: Record<string, () => Promise<void>> = {
  config,
  search,
  sorts,
  details,
  errors,
};

const choice = process.argv[2] ?? 'all';
const toRun = choice === 'all' ? Object.keys(scenarios) : [choice];

for (const name of toRun) {
  const scenario = scenarios[name];
  if (!scenario) {
    console.error(`Unknown scenario "${name}". Use: ${Object.keys(scenarios).join(', ')}, all`);
    process.exit(1);
  }
  console.log(`\n===== ${name}`);
  resetStats();
  await scenario();
  console.log(`\n(${name}: ${stats.requests} requests, ${ms(stats.totalMs)})`);
}
