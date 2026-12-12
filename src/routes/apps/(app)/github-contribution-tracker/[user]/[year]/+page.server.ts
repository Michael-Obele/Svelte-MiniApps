import { error, isHttpError } from '@sveltejs/kit';
import { GITHUB_TOKEN, VITE_GITHUB_TOKEN } from '$app/env/private';
import type { PageServerLoad } from './$types';
import * as v from 'valibot';
import { GraphQLClient, gql } from 'graphql-request';

// ========== Type Definitions ==========

export interface ContributionDay {
	contributionCount: number;
	date: string;
	color: string;
}

export interface ContributionWeek {
	contributionDays: ContributionDay[];
}

export interface Repository {
	name: string;
	nameWithOwner: string;
	url: string;
	description: string | null;
	stargazerCount: number;
	forkCount: number;
	primaryLanguage: {
		name: string;
		color: string;
	} | null;
}

export interface ContributionStats {
	totalCommitContributions: number;
	totalIssueContributions: number;
	totalPullRequestContributions: number;
	totalPullRequestReviewContributions: number;
	totalRepositoryContributions: number;
	totalRepositoriesWithContributedCommits: number;
	totalRepositoriesWithContributedIssues: number;
	totalRepositoriesWithContributedPullRequests: number;
	totalRepositoriesWithContributedPullRequestReviews: number;
	restrictedContributionsCount: number;
}

export interface ContributionData {
	user: string;
	year: string;
	totalContributions: number;
	weeks: ContributionWeek[];
	contributions: ContributionDay[];
	stats: ContributionStats;
	repositories: Repository[];
	contributionYears: number[];
}

interface RawContributionResponse {
	user: {
		contributionsCollection: {
			contributionCalendar: {
				totalContributions: number;
				weeks: ContributionWeek[];
			};
			totalCommitContributions: number;
			totalIssueContributions: number;
			totalPullRequestContributions: number;
			totalPullRequestReviewContributions: number;
			totalRepositoryContributions: number;
			totalRepositoriesWithContributedCommits: number;
			totalRepositoriesWithContributedIssues: number;
			totalRepositoriesWithContributedPullRequests: number;
			totalRepositoriesWithContributedPullRequestReviews: number;
			restrictedContributionsCount: number;
			contributionYears: number[];
		};
		repositoriesContributedTo: {
			nodes: Repository[] | null;
		};
	} | null;
}

// ========== Schema Validation ==========

const contributionQuerySchema = v.object({
	username: v.pipe(
		v.string(),
		v.minLength(1, 'Username is required'),
		v.maxLength(39, 'Username is too long'),
		v.regex(/^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i, 'Invalid GitHub username format')
	),
	year: v.pipe(
		v.string(),
		v.regex(/^\d{4}$/, 'Year must be a 4-digit number'),
		v.transform((val) => parseInt(val, 10)),
		v.minValue(2008, 'GitHub was founded in 2008'),
		v.maxValue(new Date().getFullYear(), 'Year cannot be in the future')
	)
});

// ========== GraphQL Queries ==========

const CONTRIBUTION_QUERY = gql`
	query ($username: String!, $from: DateTime!, $to: DateTime!) {
		user(login: $username) {
			contributionsCollection(from: $from, to: $to) {
				contributionCalendar {
					totalContributions
					weeks {
						contributionDays {
							contributionCount
							date
							color
						}
					}
				}
				totalCommitContributions
				totalIssueContributions
				totalPullRequestContributions
				totalPullRequestReviewContributions
				totalRepositoryContributions
				totalRepositoriesWithContributedCommits
				totalRepositoriesWithContributedIssues
				totalRepositoriesWithContributedPullRequests
				totalRepositoriesWithContributedPullRequestReviews
				restrictedContributionsCount
				contributionYears
			}
			repositoriesContributedTo(
				first: 100
				contributionTypes: [COMMIT, ISSUE, PULL_REQUEST, PULL_REQUEST_REVIEW]
				orderBy: { field: STARGAZERS, direction: DESC }
			) {
				nodes {
					name
					nameWithOwner
					url
					description
					stargazerCount
					forkCount
					primaryLanguage {
						name
						color
					}
				}
			}
		}
	}
`;

// ========== Helper Functions ==========

function createGitHubClient(): GraphQLClient {
	const token = (GITHUB_TOKEN || VITE_GITHUB_TOKEN || '').trim();
	if (!token) {
		throw error(500, 'GitHub token not configured');
	}

	return new GraphQLClient('https://api.github.com/graphql', {
		headers: {
			Authorization: `Bearer ${token}`,
			'User-Agent': 'Svelte-MiniApps-GitHub-Tracker',
			'X-GitHub-Api-Version': '2022-11-28'
		}
	});
}

/**
 * Processes raw GitHub API response (already narrowed to a present user)
 * into clean contribution data.
 */
function processContributionData(
	user: NonNullable<RawContributionResponse['user']>,
	username: string,
	year: string
): ContributionData {
	const { contributionsCollection: collection, repositoriesContributedTo } = user;
	const calendar = collection.contributionCalendar;

	const contributions = calendar.weeks.flatMap((week) =>
		week.contributionDays.map((day) => ({
			date: day.date,
			contributionCount: day.contributionCount,
			color: day.color
		}))
	);

	const stats: ContributionStats = {
		totalCommitContributions: collection.totalCommitContributions,
		totalIssueContributions: collection.totalIssueContributions,
		totalPullRequestContributions: collection.totalPullRequestContributions,
		totalPullRequestReviewContributions: collection.totalPullRequestReviewContributions,
		totalRepositoryContributions: collection.totalRepositoryContributions,
		totalRepositoriesWithContributedCommits: collection.totalRepositoriesWithContributedCommits,
		totalRepositoriesWithContributedIssues: collection.totalRepositoriesWithContributedIssues,
		totalRepositoriesWithContributedPullRequests:
			collection.totalRepositoriesWithContributedPullRequests,
		totalRepositoriesWithContributedPullRequestReviews:
			collection.totalRepositoriesWithContributedPullRequestReviews,
		restrictedContributionsCount: collection.restrictedContributionsCount
	};

	return {
		user: username,
		year,
		totalContributions: calendar.totalContributions,
		weeks: calendar.weeks,
		contributions,
		stats,
		repositories: repositoriesContributedTo.nodes ?? [],
		contributionYears: collection.contributionYears ?? []
	};
}

// ========== Load Function ==========

export const load: PageServerLoad = async ({ params }) => {
	const { user: username, year } = params;

	try {
		const validated = v.parse(contributionQuerySchema, { username, year });
		const client = createGitHubClient();

		const from = `${validated.year}-01-01T00:00:00Z`;
		const to = `${validated.year}-12-31T23:59:59Z`;

		const rawData = await client.request<RawContributionResponse>(CONTRIBUTION_QUERY, {
			username: validated.username,
			from,
			to
		});

		if (!rawData.user) {
			throw error(404, `GitHub user "${username}" not found`);
		}

		const contributionData = processContributionData(
			rawData.user,
			validated.username,
			String(validated.year)
		);

		return { contributionData };
	} catch (err) {
		if (isHttpError(err)) {
			throw err;
		}

		if (v.isValiError(err)) {
			throw error(400, 'Invalid username or year format');
		}

		if (err && typeof err === 'object') {
			const gqlError = err as { response?: { status?: number }; status?: number };
			const statusCode = gqlError.response?.status ?? gqlError.status;

			if (statusCode === 404) {
				throw error(404, `GitHub user "${username}" not found`);
			}
			if (statusCode === 401 || statusCode === 403) {
				throw error(
					500,
					'GitHub API authentication failed. Please check your token configuration.'
				);
			}
		}

		throw error(500, 'Failed to fetch GitHub contribution data');
	}
};
