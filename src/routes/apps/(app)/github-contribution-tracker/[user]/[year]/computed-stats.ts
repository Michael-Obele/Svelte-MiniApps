import type { GitCommit } from '@lucide/svelte';
import type { ContributionData, Repository } from './+page.server';

export interface ComputedStats {
	totalContributions: number;
	stats: ContributionData['stats'];
	calendarData: { date: Date; value: number; color: string }[];
	monthlyData: { month: string; date: Date; contributions: number }[];
	topRepositories: Repository[];
	languageBreakdown: { name: string; count: number }[];
	contributionTypes: {
		label: string;
		value: number;
		icon: typeof GitCommit;
		color: string;
	}[];
	insights: {
		avgPerDay: string;
		mostActiveType: string;
		repoCount: number;
		hasPrivateContributions: boolean;
		bestDay: { value: number; date: Date };
		bestMonth: string;
		bestMonthCount: number;
		activeDays: number;
		activePercentage: string;
		longestStreak: number;
	};
	contributionYears: number[];
}
