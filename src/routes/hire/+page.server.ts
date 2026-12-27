import type { PageServerLoad } from './$types';
import { GITHUB_TOKEN, VITE_GITHUB_TOKEN } from '$app/env/private';

// ─── GitHub live receipts for /hire ──────────────────────────────────────
// Every number on the page is a live receipt, fetched from GitHub's public
// API with a 1-hour TTL cache. Weekly commits come from the Commit Search
// API: one total_count query per week (16 requests/hour, batched), across
// ALL public repos by this author — search items cap at 1000, counts don't.
// Featured projects are the 5 most-starred public repos. Unauthenticated
// search allows ~10 req/min; a token (GITHUB_TOKEN env) raises the limit.
// Public repos only: unauthenticated/token search never sees private repos.
// Sections degrade independently: a rate-limited search must not blank the
// user/repo cards, and failures back off instead of re-hammering GitHub on
// every view (which keeps the quota exhausted). With no data at all, the
// page renders honest per-field "unavailable" states, never invented numbers.

type Week = { commits: number; week: number };
type RepoStat = {
	name: string;
	description: string | null;
	language: string | null;
	stars: number;
	forks: number;
	pushedAt: string | null;
	url: string;
};

type HireData = {
	weeks: Week[]; // last 16 weeks of commits across all public repos
	publicRepos: number | null;
	followers: number | null;
	lastCommitDate: string | null;
	miniAppsCommits: number | null;
	repos: RepoStat[];
};

const EMPTY: HireData = {
	weeks: [],
	publicRepos: null,
	followers: null,
	lastCommitDate: null,
	miniAppsCommits: null,
	repos: []
};

let cached: HireData | null = null;
let freshUntil = 0;
const TTL = 60 * 60 * 1000; // 1 hour
const PARTIAL_TTL = 5 * 60 * 1000; // retry sooner when a section failed
const FAILURE_TTL = 5 * 60 * 1000; // back off after a total GitHub failure

const API = 'https://api.github.com';
const GH = { Accept: 'application/vnd.github.v3+json' } as const;
const TOKEN = (GITHUB_TOKEN || VITE_GITHUB_TOKEN || '').trim();
const SEARCH_HEADERS = {
	Accept: 'application/vnd.github+json',
	...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {})
};

/** Parse `Link: ...page=N>; rel="last"` to get the total commit count. */
function lastPageFromLink(link: string | null): number | null {
	if (!link) return null;
	const m = link.match(/page=(\d+)>;\s*rel="last"/);
	return m ? Number(m[1]) : null;
}

async function fetchJson<T>(url: string, headers: Record<string, string>): Promise<{ body: T; headers: Headers }> {
	const ctrl = new AbortController();
	const timer = setTimeout(() => ctrl.abort(), 8000);
	try {
		const res = await fetch(url, { headers, signal: ctrl.signal });
		if (!res.ok) throw new Error(`GitHub ${res.status} for ${url.split('?')[0]}`);
		return { body: (await res.json()) as T, headers: res.headers };
	} finally {
		clearTimeout(timer);
	}
}

async function fetchWeeklyCommits(): Promise<{ weeks: Week[]; latest: string | null }> {
	const now = new Date();
	const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
	const DAY = 86_400_000;
	const deadline = Date.now() + 7000;
	const buckets: { from: string; to: string; week: number }[] = [];
	for (let i = 15; i >= 0; i--) {
		const start = today - (i * 7 + 6) * DAY;
		buckets.push({
			from: new Date(start).toISOString().slice(0, 10),
			to: new Date(start + 6 * DAY).toISOString().slice(0, 10),
			week: Math.floor(start / 1000)
		});
	}
	const counts: number[] = [];
	let latest: string | null = null;
	for (let b = 0; b < buckets.length; b += 4) {
		if (Date.now() > deadline) throw new Error('weekly commit search deadline exceeded');
		const results = await Promise.all(
			buckets.slice(b, b + 4).map(async (bucket, idx) => {
				const isLast = b + idx === buckets.length - 1;
				const q = encodeURIComponent(
					`author:Michael-Obele author-date:${bucket.from}..${bucket.to}`
				);
				const { body } = await fetchJson<{ total_count: number; items?: { commit?: { author?: { date?: string } } }[] }>(
					`${API}/search/commits?q=${q}&per_page=1${isLast ? '&sort=author-date&order=desc' : ''}`,
					SEARCH_HEADERS
				);
				return {
					count: body.total_count ?? 0,
					latest: isLast ? (body.items?.[0]?.commit?.author?.date ?? null) : null
				};
			})
		);
		for (const r of results) {
			counts.push(r.count);
			if (r.latest) latest = r.latest;
		}
	}
	return {
		weeks: buckets.map((bucket, i) => ({ commits: counts[i] ?? 0, week: bucket.week })),
		latest
	};
}

type GhUser = { public_repos: number; followers: number };
type GhRepo = {
	name: string;
	description: string | null;
	language: string | null;
	stargazers_count: number;
	forks_count: number;
	pushed_at: string | null;
	html_url: string;
};
type GhCommit = { commit?: { committer?: { date?: string } } };

function reasonOf(r: PromiseSettledResult<unknown>): string {
	return r.status === 'rejected' ? (r.reason instanceof Error ? r.reason.message : String(r.reason)) : '';
}

async function fetchAll(): Promise<{ data: HireData; sectionsOk: number; weeklyOk: boolean }> {
	const [weeklyR, userR, reposR, commitsR] = await Promise.allSettled([
		fetchWeeklyCommits(),
		fetchJson<GhUser>(`${API}/users/Michael-Obele`, GH),
		fetchJson<GhRepo[]>(`${API}/users/Michael-Obele/repos?per_page=100&sort=pushed`, GH),
		fetchJson<GhCommit[]>(`${API}/repos/Michael-Obele/Svelte-MiniApps/commits?per_page=1`, GH)
	]);
	if (weeklyR.status === 'rejected') console.error('[hire] weekly commits unavailable:', reasonOf(weeklyR));
	if (userR.status === 'rejected') console.error('[hire] user unavailable:', reasonOf(userR));
	if (reposR.status === 'rejected') console.error('[hire] repos unavailable:', reasonOf(reposR));
	if (commitsR.status === 'rejected') console.error('[hire] commits unavailable:', reasonOf(commitsR));

	const weekly = weeklyR.status === 'fulfilled' ? weeklyR.value : null;
	const user = userR.status === 'fulfilled' ? userR.value.body : null;
	const repos = reposR.status === 'fulfilled' && Array.isArray(reposR.value.body) ? reposR.value.body : [];
	const commits = commitsR.status === 'fulfilled' && Array.isArray(commitsR.value.body) ? commitsR.value.body : [];
	const lastCommitDate = weekly?.latest ?? commits[0]?.commit?.committer?.date ?? null;

	const sectionsOk = [weeklyR, userR, reposR, commitsR].filter((r) => r.status === 'fulfilled').length;
	return {
		data: {
			weeks: weekly?.weeks ?? [],
			publicRepos: user?.public_repos ?? null,
			followers: user?.followers ?? null,
			lastCommitDate,
			miniAppsCommits:
				commitsR.status === 'fulfilled' && commits.length
					? (lastPageFromLink(commitsR.value.headers.get('link')) ?? null)
					: null,
			repos: [...repos]
				.sort((a, b) => b.stargazers_count - a.stargazers_count)
				.slice(0, 5)
				.map((r) => ({
					name: r.name,
					description: r.description ?? null,
					language: r.language ?? null,
					stars: r.stargazers_count,
					forks: r.forks_count,
					pushedAt: r.pushed_at ?? null,
					url: r.html_url
				}))
		},
		sectionsOk,
		weeklyOk: weeklyR.status === 'fulfilled'
	};
}

export const load: PageServerLoad = async (): Promise<HireData> => {
	const now = Date.now();
	if (cached && now < freshUntil) return cached;

	const { data, sectionsOk, weeklyOk } = await fetchAll();
	if (sectionsOk === 0) {
		// Total failure: serve the last good snapshot (or honest empty) and
		// back off — refetching on every view keeps GitHub quotas exhausted.
		freshUntil = now + FAILURE_TTL;
		return cached ?? EMPTY;
	}
	cached = data;
	freshUntil = now + (weeklyOk ? TTL : PARTIAL_TTL);
	return data;
};
