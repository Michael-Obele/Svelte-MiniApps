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
// On failure we serve the last good snapshot; with none, the page renders
// honest per-field "unavailable" states instead of invented numbers.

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

let cached: HireData | null = null;
let cacheTimestamp = 0;
const TTL = 60 * 60 * 1000; // 1 hour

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

async function fetchWeeklyCommits(): Promise<{ weeks: Week[]; latest: string | null }> {
	const now = new Date();
	const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
	const DAY = 86_400_000;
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
		const results = await Promise.all(
			buckets.slice(b, b + 4).map(async (bucket, idx) => {
				const isLast = b + idx === buckets.length - 1;
				const q = encodeURIComponent(
					`author:Michael-Obele author-date:${bucket.from}..${bucket.to}`
				);
				const res = await fetch(
					`${API}/search/commits?q=${q}&per_page=1${isLast ? '&sort=author-date&order=desc' : ''}`,
					{ headers: SEARCH_HEADERS }
				);
				if (!res.ok) throw new Error(`commit search failed: ${res.status}`);
				const body = (await res.json()) as {
					total_count: number;
					items?: { commit?: { author?: { date?: string } } }[];
				};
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

async function fetchAll(): Promise<HireData> {
	const [weekly, userRes, reposRes, commitsRes] = await Promise.all([
		fetchWeeklyCommits(),
		fetch(`${API}/users/Michael-Obele`, { headers: GH }),
		fetch(`${API}/users/Michael-Obele/repos?per_page=100&sort=pushed`, { headers: GH }),
		fetch(`${API}/repos/Michael-Obele/Svelte-MiniApps/commits?per_page=1`, { headers: GH })
	]);

	if (!userRes.ok) throw new Error('GitHub API rejected the request');
	const user = (await userRes.json()) as { public_repos: number; followers: number };
	const repos = (await reposRes.json()) as Array<{
		name: string;
		description: string | null;
		language: string | null;
		stargazers_count: number;
		forks_count: number;
		pushed_at: string | null;
		html_url: string;
	}>;
	const commits = (await commitsRes.json()) as Array<{
		commit?: { committer?: { date?: string } };
	}>;
	const lastCommitDate = weekly.latest ?? commits[0]?.commit?.committer?.date ?? null;

	const weeks: Week[] = weekly.weeks;

	const found: RepoStat[] = [...repos]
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
		}));

	return {
		weeks,
		publicRepos: user.public_repos ?? null,
		followers: user.followers ?? null,
		lastCommitDate,
		miniAppsCommits: commits.length
			? (lastPageFromLink(commitsRes.headers.get('link')) ?? null)
			: null,
		repos: found
	};
}

export const load: PageServerLoad = async (): Promise<HireData> => {
	const now = Date.now();
	if (cached && now - cacheTimestamp < TTL) return cached;

	try {
		const data = await fetchAll();
		cached = data;
		cacheTimestamp = now;
		return data;
	} catch {
		// Serve the last good snapshot; otherwise an honest "signal lost" state.
		return (
			cached ?? {
				weeks: [],
				publicRepos: null,
				followers: null,
				lastCommitDate: null,
				miniAppsCommits: null,
				repos: []
			}
		);
	}
};
