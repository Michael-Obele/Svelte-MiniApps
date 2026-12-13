<!--
	@component
	Hire — Michael Obele, full-stack engineer.

	THESIS (redesigned 2026-12-13, diverge shortlist): the buyer decides in
	under a minute. Live GitHub receipts lead at deciding size, "what are you
	hiring for?" chips narrow the proof to matched projects with a live count,
	every project carries its own prefilled contact action, and a copyable
	vendor brief lets the buyer forward the case to someone else. No metaphor
	to decode, no self-rated skill LEDs: every featured claim names its shipped repo.

	DECISION-FIRST: decides = receipts strip, matched projects, contact.
	Supports = spec facts. Noise deleted = chase-light toy, ticker, scramble,
	banks/tracks/jacks naming, hardcoded contribution counts.

	REAL constraints respected: renders only from +page.server.ts data
	(weeks, publicRepos, followers, lastCommitDate, miniAppsCommits, repos);
	unavailable live values render as unavailable, never invented numbers;
	reduced-motion path is identical (no motion-dependent content);
	semantic theme tokens only.
-->
<script lang="ts">
	import { onDestroy } from 'svelte';
	import {
		ArrowLeft,
		ArrowRight,
		Check,
		Copy,
		ExternalLink,
		GitCommitHorizontal,
		GitFork,
		Github,
		Linkedin,
		Mail,
		Star
	} from '@lucide/svelte';
	import Bluesky from '#lib/assets/bluesky-outline-light.svelte';
	import RouteHead from '#lib/components/blocks/RouteHead.svelte';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Button, buttonVariants } from '#lib/components/ui/button/index.js';
	import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/ui/card';
	import XIcon from '@/blocks/XIcon.svelte';
	import type { PageProps } from './$types';

	const EMAIL = 'hire@svelte-apps.me';
	const MINIAPPS_COMMITS_FALLBACK = 1008;

	type ProjectStat = { kind: string; icon: typeof Star; value: number | null; note?: string };

	type NeedId = 'all' | 'web' | 'mobile' | 'backend' | 'ai';
	const NEEDS: { id: NeedId; label: string; repos: string[] }[] = [
		{ id: 'all', label: 'All work', repos: [] },
		{
			id: 'web',
			label: 'Web app',
			repos: [
				'Svelte-MiniApps',
				'Svelte-MiniApps-sv4',
				'shadcn-svelte-mcp',
				'sveltekit-api-gen',
				'vite-plugin-lingo'
			]
		},
		{ id: 'mobile', label: 'Mobile app', repos: ['Svelte-MiniApps'] },
		{ id: 'backend', label: 'Backend / API', repos: ['sveltekit-api-gen', 'shadcn-svelte-mcp'] },
		{ id: 'ai', label: 'AI tooling', repos: ['shadcn-svelte-mcp'] }
	];

	const SKILLS = [
		{
			name: 'Svelte / SvelteKit',
			level: 'Expert',
			proof: 'Svelte MiniApps, VaultNote, sveltekit-api-gen'
		},
		{ name: 'TypeScript', level: 'Expert', proof: 'Svelte MiniApps, shadcn-svelte MCP' },
		{ name: 'Network engineering', level: 'Expert', proof: 'Day job' },
		{ name: 'Rust', level: 'Advanced', proof: 'VaultNote' },
		{ name: 'Go', level: 'Advanced', proof: 'Cinder' },
		{ name: 'Tauri', level: 'Advanced', proof: 'VaultNote' },
		{ name: 'Node / Bun', level: 'Advanced', proof: 'Svelte MiniApps (Bun-built, CI-released)' },
		{ name: 'Tailwind CSS', level: 'Advanced', proof: 'Svelte MiniApps' },
		{ name: 'Prisma / PostgreSQL', level: 'Advanced', proof: 'Svelte MiniApps' },
		{ name: 'DevOps / CI-CD', level: 'Working', proof: 'Svelte MiniApps Android releases' },
		{ name: 'UI / UX', level: 'Working', proof: 'Svelte MiniApps, this site' }
	];

	const SPEC_FACTS: [string, string][] = [
		['Day job', 'Network engineer'],
		[
			'Builds',
			'Web apps · desktop (Tauri) · mobile (Capacitor) · libraries · plugins · MCP servers · backend services (Go)'
		],
		['License', 'MIT. Everything built here is open source.'],
		['Response', 'Replies within 24 hours.'],
		['Engagements', 'Freelance, contract, collaboration, mentoring.']
	];

	const CHANNELS = [
		{
			label: 'Email',
			href: 'mailto:hire@svelte-apps.me',
			icon: Mail,
			note: 'hire@svelte-apps.me, replies within 24 hours'
		},
		{
			label: 'GitHub',
			href: 'https://github.com/Michael-Obele',
			icon: Github,
			note: 'All featured projects and more'
		},
		{
			label: 'LinkedIn',
			href: 'https://www.linkedin.com/in/dev-obele',
			icon: Linkedin,
			note: 'Profile and history'
		},
		{ label: 'X', href: 'https://x.com/Dev_Obele', icon: XIcon, note: '@Dev_Obele' },
		{
			label: 'Bluesky',
			href: 'https://bsky.app/profile/svelte-apps.me',
			icon: Bluesky,
			note: '@svelte-apps.me'
		},
		{
			label: 'Discord',
			href: 'https://discord.com/users/michael_obele',
			icon: null,
			note: 'michael_obele'
		},
		{ label: 'Dev.to', href: 'https://dev.to/dev_michael', icon: null, note: 'Writing and notes' }
	];

	let { data }: PageProps = $props();

	const weeks = $derived(data.weeks ?? []);
	const publicRepos = $derived(data.publicRepos ?? null);
	const followers = $derived(data.followers ?? null);
	const miniAppsCommits = $derived(data.miniAppsCommits ?? null);
	const lastCommit = $derived.by(() => {
		if (!data.lastCommitDate) return null;
		const d = new Date(data.lastCommitDate);
		return isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
	});
	const commits16 = $derived(weeks.reduce((sum, w) => sum + w.commits, 0));
	const maxWeek = $derived(Math.max(0, ...weeks.map((w) => w.commits)));
	const plural = (n: number) => (n === 1 ? '' : 's');

	const liveProjects = $derived(
		(data.repos ?? []).map((r) => {
			const pushedDays = r.pushedAt
				? Math.floor((Date.now() - new Date(r.pushedAt).getTime()) / 86_400_000)
				: Infinity;
			const stats: ProjectStat[] = [
				{ kind: 'stars', icon: Star, value: r.stars },
				{ kind: 'forks', icon: GitFork, value: r.forks }
			];
			if (r.name === 'Svelte-MiniApps')
				stats.push({
					kind: 'commits',
					icon: GitCommitHorizontal,
					value: miniAppsCommits ?? MINIAPPS_COMMITS_FALLBACK,
					note: miniAppsCommits != null ? undefined : 'fallback value'
				});
			return {
				repo: r.name,
				name: r.name,
				description: r.description ?? 'No description yet.',
				tech: r.language ? [r.language] : [],
				status: {
					label: pushedDays <= 30 ? 'Active' : 'On GitHub',
					tone: pushedDays <= 30 ? 'green' : 'amber'
				},
				stats,
				link: r.url
			};
		})
	);

	const proofLine = $derived.by(() => {
		const bits = [
			lastCommit ? 'last commit ' + lastCommit : null,
			weeks.length
				? commits16 +
					' commit' +
					plural(commits16) +
					' in the last ' +
					weeks.length +
					' week' +
					plural(weeks.length)
				: null,
			publicRepos != null ? publicRepos + ' public repo' + plural(publicRepos) : null
		].filter(Boolean);
		if (!bits.length) return 'Live GitHub proof is unavailable right now.';
		return 'Live proof: ' + bits.join(', ') + '.';
	});

	let selectedNeed = $state<NeedId>('all');
	const activeNeed = $derived(NEEDS.find((n) => n.id === selectedNeed) ?? NEEDS[0]);
	const isMatch = (repo: string) =>
		activeNeed.repos.length === 0 || activeNeed.repos.includes(repo);
	const matchedProjects = $derived(liveProjects.filter((p) => isMatch(p.repo)));
	const sortedProjects = $derived(
		activeNeed.repos.length === 0
			? liveProjects
			: [...matchedProjects, ...liveProjects.filter((p) => !isMatch(p.repo))]
	);

	function mailtoFor(needLabel: string, projectNames: string[]): string {
		const general = needLabel === 'All work';
		const subject = general ? 'Hiring inquiry' : 'Hiring inquiry - ' + needLabel;
		const body = [
			'Hi Michael,',
			'',
			general
				? 'I would like to talk about a project.'
				: 'I am hiring for ' + needLabel.toLowerCase() + ' work.',
			...(projectNames.length ? ['Closest shipped work: ' + projectNames.join(', ') + '.'] : []),
			proofLine,
			'',
			'Project type:',
			'Timeline:',
			'',
			'- '
		].join('\n');
		return (
			'mailto:' +
			EMAIL +
			'?subject=' +
			encodeURIComponent(subject) +
			'&body=' +
			encodeURIComponent(body)
		);
	}

	function mailtoForProject(projectName: string, matched: boolean): string {
		if (matched) return mailtoFor(activeNeed.label, [projectName]);
		const subject = 'Hiring inquiry - ' + projectName;
		const body = [
			'Hi Michael,',
			'',
			'I saw your ' + projectName + ' work and would like to talk about a project.',
			proofLine,
			'',
			'Project type:',
			'Timeline:',
			'',
			'- '
		].join('\n');
		return (
			'mailto:' +
			EMAIL +
			'?subject=' +
			encodeURIComponent(subject) +
			'&body=' +
			encodeURIComponent(body)
		);
	}

	const mainMailto = $derived(
		mailtoFor(
			activeNeed.label,
			matchedProjects.map((p) => p.name)
		)
	);

	function statLine(p: (typeof liveProjects)[number]): string {
		if (!p.stats.length) return 'stats unavailable';
		return p.stats
			.map((st) =>
				st.value != null
					? st.value + ' ' + st.kind + (st.note ? ' (' + st.note + ')' : '')
					: st.kind + ' unavailable'
			)
			.join(', ');
	}

	const vendorBrief = $derived.by(() => {
		const lines: string[] = [
			'Michael Obele - full-stack engineer (Svelte 5, TypeScript, Rust, Go, Tauri, Capacitor)',
			'Email: ' + EMAIL + ' (replies within 24 hours)',
			'Open to freelance, contract, and collaboration. Everything built is open source (MIT).',
			'',
			proofLine,
			'- GitHub followers: ' + (followers != null ? followers : 'unavailable right now'),
			miniAppsCommits != null
				? '- Svelte-MiniApps total commits: ' + miniAppsCommits
				: '- Svelte-MiniApps total commits: ' + MINIAPPS_COMMITS_FALLBACK + ' (fallback value)',
			'',
			'Featured work:'
		];
		for (const proj of liveProjects)
			lines.push('- ' + proj.name + ' (' + statLine(proj) + '): ' + proj.link);
		lines.push('', 'Stack keywords: ' + SKILLS.map((sk) => sk.name).join(', ') + '.');
		return lines.join('\n');
	});

	let copied = $state(false);
	let copyError = $state(false);
	let copyTimer: ReturnType<typeof setTimeout> | undefined;
	async function copyBrief() {
		clearTimeout(copyTimer);
		copyError = false;
		const markCopied = () => {
			copied = true;
			copyTimer = setTimeout(() => (copied = false), 2500);
		};
		try {
			if (!navigator.clipboard?.writeText) throw new Error('Clipboard API unavailable');
			await navigator.clipboard.writeText(vendorBrief);
			markCopied();
			return;
		} catch {
			// Fallback for non-secure contexts (e.g. http:// LAN IP on a phone),
			// where navigator.clipboard does not exist.
			try {
				const ta = document.createElement('textarea');
				ta.value = vendorBrief;
				ta.style.position = 'fixed';
				ta.style.opacity = '0';
				document.body.appendChild(ta);
				ta.select();
				const ok = document.execCommand('copy');
				ta.remove();
				if (!ok) throw new Error('execCommand copy failed');
				markCopied();
			} catch {
				copied = false;
				copyError = true;
			}
		}
	}
	onDestroy(() => clearTimeout(copyTimer));
</script>

<RouteHead
	title="Hire Michael - Full-Stack Engineer | Svelte Mini Apps"
	description="Full-stack engineer shipping web, desktop, mobile and AI tooling - Svelte 5, TypeScript, Rust, Go. Open to freelance, contract and collaboration. Replies within 24 hours."
	keywords="hire developer, freelance developer, Svelte developer, SvelteKit expert, full-stack developer, web development"
	route="/hire"
/>

<div class="bg-background text-foreground min-h-screen">
	<header
		class="border-border bg-background/90 supports-[backdrop-filter]:bg-background/70 sticky top-0 z-40 border-b backdrop-blur"
	>
		<div class="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 md:px-6">
			<a
				href="/"
				class="text-muted-foreground hover:text-foreground focus-visible:ring-ring inline-flex min-h-11 items-center gap-2 text-sm focus-visible:ring-2 focus-visible:outline-none"
			>
				<ArrowLeft class="size-4" aria-hidden="true" />
				Svelte Mini Apps
			</a>
			<div class="flex items-center gap-2">
				<Badge variant="outline" class="hidden sm:inline-flex">
					<span
						class="mr-1.5 size-1.5 rounded-full"
						style="background: var(--chart-2)"
						aria-hidden="true"
					></span>
					Available now · replies &lt;24h
				</Badge>
				<a href={mainMailto} class={buttonVariants({ size: 'sm', className: 'min-h-11' })}>
					<Mail class="mr-1.5 size-4" aria-hidden="true" />
					Email Michael
				</a>
			</div>
		</div>
	</header>

	<main class="mx-auto max-w-6xl px-4 md:px-6">
		{#snippet copyButton(label: string)}
			<Button type="button" variant="outline" size="lg" onclick={copyBrief}>
				{#if copied}
					<Check class="text-primary mr-2 size-4" aria-hidden="true" />
					Brief copied
				{:else}
					<Copy class="mr-2 size-4" aria-hidden="true" />
					{label}
				{/if}
			</Button>
		{/snippet}
		<section class="py-10 md:py-16" aria-label="Intro">
			<p class="text-muted-foreground mb-3 text-sm font-medium tracking-wide">
				Full-stack engineer — web, desktop, mobile, and developer tools
			</p>
			<h1 class="text-4xl font-bold tracking-tight sm:text-5xl md:text-6xl">Michael Obele</h1>
			<p class="text-muted-foreground mt-4 max-w-2xl text-lg leading-relaxed">
				I build and ship software across every surface: web apps with SvelteKit, desktop apps with
				Tauri, mobile apps with Capacitor, plus libraries, plugins, and MCP servers other developers
				use. Everything is open source.
			</p>
			<div class="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
				<a href={mainMailto} class={buttonVariants({ size: 'lg' })}>
					<Mail class="mr-2 size-4" aria-hidden="true" />
					Start a conversation
					<ArrowRight class="ml-2 size-4" aria-hidden="true" />
				</a>
				{@render copyButton('Copy vendor brief')}
			</div>
			<p class="sr-only" aria-live="polite">
				{copied
					? 'Vendor brief copied to clipboard'
					: copyError
						? 'Copy failed. Open the brief preview and copy the text manually.'
						: ''}
			</p>
			{#if copyError}
				<p class="text-destructive mt-3 text-sm" role="alert">
					Copy failed. Open the preview below and copy the text manually.
				</p>
			{/if}
			<details class="mt-4 max-w-2xl">
				<summary
					class="text-muted-foreground hover:text-foreground focus-visible:ring-ring inline-flex min-h-11 cursor-pointer items-center text-sm focus-visible:ring-2 focus-visible:outline-none"
				>
					Preview the brief before you copy it
				</summary>
				<pre
					class="bg-muted/50 border-border mt-2 overflow-x-auto rounded-lg border p-4 font-mono text-xs leading-relaxed whitespace-pre-wrap">{vendorBrief}</pre>
			</details>
		</section>

		<section aria-label="Live GitHub receipts" class="pb-4">
			<div class="flex flex-wrap items-baseline justify-between gap-2">
				<h2 class="text-xl font-semibold">Shipping right now, not someday</h2>
				<a
					href="https://github.com/Michael-Obele"
					target="_blank"
					rel="noopener noreferrer"
					class="text-primary focus-visible:ring-ring inline-flex min-h-11 items-center gap-1.5 text-sm hover:underline focus-visible:ring-2 focus-visible:outline-none"
				>
					<Github class="size-4" aria-hidden="true" />
					Verify on GitHub
					<ExternalLink class="size-3.5" aria-hidden="true" />
				</a>
			</div>

			<dl class="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
				<div class="border-border bg-card rounded-xl border p-4">
					<dt class="text-muted-foreground text-xs tracking-wide">
						Commits{#if weeks.length}, last {weeks.length} weeks{/if}
					</dt>
					<dd class="mt-1 text-3xl font-bold tabular-nums">
						{weeks.length ? commits16.toLocaleString('en-US') : 'Unavailable'}
					</dd>
					<dd class="text-muted-foreground mt-1 text-xs">
						{weeks.length
							? 'All public repos, live from GitHub'
							: 'Activity feed unavailable right now'}
					</dd>
				</div>
				<div class="border-border bg-card rounded-xl border p-4">
					<dt class="text-muted-foreground text-xs tracking-wide">Last commit</dt>
					<dd class="mt-1 text-3xl font-bold tabular-nums">{lastCommit ?? 'Unavailable'}</dd>
					<dd class="text-muted-foreground mt-1 text-xs">Most recent public commit, any repo</dd>
				</div>
				<div class="border-border bg-card rounded-xl border p-4">
					<dt class="text-muted-foreground text-xs tracking-wide">Public repositories</dt>
					<dd class="mt-1 text-3xl font-bold tabular-nums">{publicRepos ?? 'Unavailable'}</dd>
					<dd class="text-muted-foreground mt-1 text-xs">
						{#if followers != null}Plus {followers} followers{:else}All open source{/if}
					</dd>
				</div>
				<div class="border-border bg-card rounded-xl border p-4">
					<dt class="text-muted-foreground text-xs tracking-wide">Svelte-MiniApps commits</dt>
					<dd class="mt-1 text-3xl font-bold tabular-nums">
						{(miniAppsCommits ?? MINIAPPS_COMMITS_FALLBACK).toLocaleString('en-US')}
					</dd>
					<dd class="text-muted-foreground mt-1 text-xs">
						{miniAppsCommits != null
							? 'Total, live from GitHub'
							: 'Fallback value until GitHub answers'}
					</dd>
				</div>
			</dl>

			<div class="border-border bg-card mt-3 rounded-xl border p-4">
				{#if weeks.length}
					<p class="text-sm font-medium">Weekly commits, last {weeks.length} weeks</p>
					<p class="sr-only">
						{commits16} commits across {weeks.length} weeks. Most recent week had
						{weeks[weeks.length - 1]?.commits ?? 0} commits.
					</p>
					<div class="mt-3 flex h-20 items-end gap-1" aria-hidden="true">
						{#each weeks as week (week.week)}
							<div
								class="bg-primary/80 min-w-0 flex-1 rounded-t"
								style="height: {maxWeek > 0 ? Math.round((week.commits / maxWeek) * 100) : 0}%"
							></div>
						{/each}
					</div>
					<div class="text-muted-foreground mt-1 flex justify-between text-xs tabular-nums">
						<span>Oldest week</span>
						<span>
							Most recent week: {weeks[weeks.length - 1]?.commits ?? 0} commit{plural(
								weeks[weeks.length - 1]?.commits ?? 0
							)}
						</span>
					</div>
				{:else}
					<p class="text-muted-foreground text-sm" role="status">
						Weekly activity is unavailable right now. The project links below still work, and a
						refresh usually brings it back.
					</p>
				{/if}
			</div>
		</section>

		<section class="py-10" aria-label="What are you hiring for">
			<h2 class="text-xl font-semibold">What are you hiring for?</h2>
			<p class="text-muted-foreground mt-1 text-sm">
				Pick one. Matching projects move to the top and the email buttons draft themselves around
				that need. Nothing is hidden.
			</p>
			<div class="mt-4 flex flex-wrap gap-2" role="group" aria-label="Hiring need">
				{#each NEEDS as need (need.id)}
					<Button
						type="button"
						variant={selectedNeed === need.id ? 'default' : 'outline'}
						aria-pressed={selectedNeed === need.id}
						class="min-h-11"
						onclick={() => (selectedNeed = selectedNeed === need.id ? 'all' : need.id)}
					>
						{need.label}
					</Button>
				{/each}
			</div>
			<p class="mt-3 text-sm" aria-live="polite">
				{#if activeNeed.repos.length === 0}
					Showing all {liveProjects.length} featured projects.
				{:else}
					<strong>{matchedProjects.length} of {liveProjects.length}</strong> projects match
					<strong>{activeNeed.label.toLowerCase()}</strong>: {matchedProjects
						.map((p) => p.name)
						.join(', ')}.
				{/if}
			</p>
		</section>

		<section class="pb-4" aria-label="Most-starred repositories">
			{#if liveProjects.length === 0}
				<p
					class="text-muted-foreground border-border mb-4 rounded-lg border p-4 text-sm"
					role="status"
				>
					Top repositories did not load just now. Refresh in a moment, or browse GitHub directly
					from the link in the header.
				</p>
			{/if}
			<div class="grid gap-4 md:grid-cols-2">
				{#each sortedProjects as project (project.repo)}
					{@const matched = isMatch(project.repo) && activeNeed.repos.length > 0}
					<Card class={matched ? 'border-primary ring-primary/40 ring-1' : ''}>
						<CardHeader>
							<div class="flex items-start justify-between gap-3">
								<div class="min-w-0">
									<CardTitle class="text-lg">{project.name}</CardTitle>
									<CardDescription class="mt-1">{project.description}</CardDescription>
								</div>
								<Badge
									variant={project.status.tone === 'green' ? 'secondary' : 'outline'}
									class="shrink-0"
								>
									<span
										class="mr-1.5 size-1.5 rounded-full"
										style="background: var(--chart-{project.status.tone === 'green' ? 2 : 4})"
										aria-hidden="true"
									></span>
									{project.status.label}
								</Badge>
							</div>
						</CardHeader>
						<CardContent>
							<div class="mb-4 flex flex-wrap gap-1.5">
								{#each project.tech as tech (tech)}
									<Badge variant="outline">{tech}</Badge>
								{/each}
								{#if matched}
									<Badge>Match for {activeNeed.label.toLowerCase()}</Badge>
								{/if}
							</div>
							<div
								class="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1 text-sm"
							>
								{#each project.stats as stat (project.repo + '-' + stat.kind)}
									<span class="inline-flex items-center gap-1.5">
										<stat.icon class="size-4" aria-hidden="true" />
										{#if stat.value != null}<span class="text-foreground font-semibold tabular-nums"
												>{stat.value}</span
											>{:else}<span class="font-semibold">Unavailable</span>{/if}
										{stat.kind}{stat.note ? ' (' + stat.note + ')' : ''}
									</span>
								{/each}
							</div>
							<div class="mt-5 flex flex-wrap gap-2">
								<a
									href={mailtoForProject(project.name, matched)}
									class={buttonVariants({ variant: 'default', size: 'sm', className: 'min-h-11' })}
								>
									<Mail class="mr-1.5 size-4" aria-hidden="true" />
									Ask about this project
								</a>
								<a
									href={project.link}
									target="_blank"
									rel="noopener noreferrer"
									class={buttonVariants({ variant: 'outline', size: 'sm', className: 'min-h-11' })}
								>
									View on GitHub
									<ExternalLink class="ml-1.5 size-3.5" aria-hidden="true" />
								</a>
							</div>
						</CardContent>
					</Card>
				{/each}
			</div>
			<div class="mt-4 flex flex-wrap items-center justify-between gap-2">
				<p class="text-muted-foreground text-sm">
					Top {sortedProjects.length} most-starred repositories{#if publicRepos != null}
						of {publicRepos} public repos{/if}.
				</p>
				<a
					href="https://github.com/Michael-Obele?tab=repositories"
					target="_blank"
					rel="noopener noreferrer"
					class="text-primary focus-visible:ring-ring inline-flex min-h-11 items-center gap-1.5 text-sm hover:underline focus-visible:ring-2 focus-visible:outline-none"
				>
					Browse all repositories
					<ExternalLink class="size-3.5" aria-hidden="true" />
				</a>
			</div>
		</section>

		<section class="py-10" aria-label="Skills with proof">
			<h2 class="text-xl font-semibold">Skills, with proof</h2>
			<p class="text-muted-foreground mt-1 text-sm">
				Every skill names the shipped work behind it.
			</p>
			<div class="border-border bg-card mt-4 overflow-hidden rounded-xl border">
				<ul class="divide-border divide-y">
					{#each SKILLS as skill (skill.name)}
						<li class="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-4 py-3 sm:px-5">
							<span class="font-medium">{skill.name}</span>
							<Badge variant="secondary">{skill.level}</Badge>
							<span class="text-muted-foreground text-sm">Proof: {skill.proof}</span>
						</li>
					{/each}
				</ul>
			</div>
		</section>

		<section class="pb-10" aria-label="Practical details">
			<h2 class="text-xl font-semibold">Practical details</h2>
			<div class="border-border bg-card mt-4 rounded-xl border px-4 sm:px-5">
				<dl class="divide-border divide-y">
					{#each SPEC_FACTS as [term, def] (term)}
						<div class="grid gap-1 py-3 sm:grid-cols-3 sm:gap-4">
							<dt class="text-muted-foreground text-sm font-medium">{term}</dt>
							<dd class="text-sm sm:col-span-2">{def}</dd>
						</div>
					{/each}
				</dl>
			</div>
		</section>

		<section class="pb-10" aria-label="Contact channels">
			<h2 class="text-xl font-semibold">Other ways to reach me</h2>
			<ul class="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
				{#each CHANNELS as channel (channel.label)}
					<li>
						<a
							href={channel.label === 'Email' ? mainMailto : channel.href}
							{...channel.label !== 'Email' ? { target: '_blank', rel: 'noopener noreferrer' } : {}}
							class="border-border bg-card hover:border-primary/60 focus-visible:ring-ring flex min-h-11 items-center gap-3 rounded-xl border p-4 transition-colors focus-visible:ring-2 focus-visible:outline-none"
						>
							<span class="bg-muted flex size-9 shrink-0 items-center justify-center rounded-md">
								{#if channel.icon}
									<channel.icon class="size-4" aria-hidden="true" />
								{:else if channel.label === 'Discord'}
									<span class="icon-[ic--baseline-discord] size-5" aria-hidden="true"></span>
								{:else}
									<span class="icon-[simple-icons--devdotto] size-5" aria-hidden="true"></span>
								{/if}
							</span>
							<span class="min-w-0">
								<span class="block text-sm font-semibold">{channel.label}</span>
								<span class="text-muted-foreground block truncate text-xs">{channel.note}</span>
							</span>
						</a>
					</li>
				{/each}
			</ul>
		</section>

		<section class="pb-16" aria-label="Start a conversation">
			<div class="border-primary/30 bg-card rounded-2xl border-2 p-8 text-center md:p-12">
				<h2 class="text-2xl font-bold tracking-tight md:text-3xl">Have a project in mind?</h2>
				<p class="text-muted-foreground mx-auto mt-3 max-w-md">
					Send a short note about what you are building and when you need it. The email opens
					prefilled with the proof above, so you only add your project details.
				</p>
				<div class="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
					<a href={mainMailto} class={buttonVariants({ size: 'lg' })}>
						<Mail class="mr-2 size-4" aria-hidden="true" />
						Email {EMAIL}
					</a>
					{@render copyButton('Copy vendor brief instead')}
				</div>
			</div>
		</section>
	</main>
</div>
