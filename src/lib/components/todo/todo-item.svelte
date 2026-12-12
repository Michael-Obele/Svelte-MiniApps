<script lang="ts">
	import { FlexiWidget } from 'svelte-flexiboards';
	import { Pencil, X, CheckCircle2, ArrowRight } from '@lucide/svelte';
	import Grabber from '../common/grabber.svelte';
	import { todoStore, toggleTodoCompleted } from '#lib/stores/todo-store.svelte.js';
	import type { Todo } from '#lib/types.js';
	import type { Snippet } from 'svelte';
	import type { FlexiWidgetProps } from 'svelte-flexiboards';

	// Define props interface
	interface Props extends FlexiWidgetProps {
		todo: Todo;
		columnId: string;
		onEdit: (todo: Todo, columnId: string) => void;
		onDelete: (todoId: string, columnId: string) => void;
		onMoveNext?: (todoId: string, columnId: string) => void;
		children?: Snippet<[{ widget: FlexiWidgetProps }]>;
	}

	let { todo, columnId, onEdit, onDelete, onMoveNext, ...props }: Props = $props();

	// FlexiTarget swaps its children for the lib's internal widget registry once
	// registration completes, so the registration-time props go stale after a drag.
	// Read the live todo/column from the store by id: the store is the single
	// source of truth and there is no local copy of "completed" to race with it.
	let currentColumn = $derived(
		todoStore.current.columns.find((c) => c.todos.some((t) => t.id === todo.id))
	);
	let currentTodo = $derived(currentColumn?.todos.find((t) => t.id === todo.id));
	let currentColumnId = $derived(currentColumn?.id ?? columnId);
	let isCompleted = $derived(currentTodo?.completed ?? todo.completed);
	let displayText = $derived(currentTodo?.text ?? todo.text);
	let hasNextColumn = $derived(
		!!currentColumn &&
			todoStore.current.columns.indexOf(currentColumn) < todoStore.current.columns.length - 1
	);

	let showCompletionIcon: boolean = $state(false);

	// Show completion icon briefly when item is checked
	$effect(() => {
		if (isCompleted) {
			showCompletionIcon = true;
			const timer = setTimeout(() => {
				showCompletionIcon = false;
			}, 1500);

			return () => clearTimeout(timer);
		}
	});

	function handleCheckboxChange() {
		toggleTodoCompleted(currentColumnId, todo.id);
	}
</script>

<FlexiWidget
	{...props}
	metadata={{ todoId: todo.id, columnId }}
	class={(widget) => [
		'flex items-center rounded-md bg-white p-2 shadow-sm transition-all duration-300 dark:bg-gray-800',
		isCompleted && 'border-l-4 border-green-500 bg-gray-50 dark:bg-gray-900',
		widget.isGrabbed && 'animate-pulse opacity-50',
		widget.isShadow && 'opacity-50'
	]}
>
	{#snippet children({ widget })}
		<div class="flex w-full items-center justify-between">
			<div class="relative flex items-center gap-2">
				{#if widget.draggable}
					<Grabber size={16} class="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300" />
				{/if}
				<input
					type="checkbox"
					checked={isCompleted}
					onclick={(e) => e.stopPropagation()}
					onchange={handleCheckboxChange}
					aria-label={isCompleted
						? `Mark "${displayText}" as not completed`
						: `Mark "${displayText}" as completed`}
					class="pointer-events-auto relative z-10 mr-2 h-4 w-4 cursor-pointer rounded border-gray-300 text-green-500 focus:ring-green-500 dark:border-gray-600"
				/>
				{#if showCompletionIcon}
					<div class="absolute top-0 left-6 animate-bounce text-green-500">
						<CheckCircle2 size={16} />
					</div>
				{/if}
				<span
					class={isCompleted
						? 'flex-1 font-medium text-gray-500 line-through transition-all duration-300'
						: 'flex-1 truncate transition-all duration-300'}
				>
					{displayText}
				</span>
			</div>
			<div class="flex items-center gap-2">
				{#if onMoveNext && hasNextColumn}
					<button
						class="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-blue-500 dark:hover:bg-gray-700 dark:hover:text-blue-400"
						onclick={(e) => {
							e.stopPropagation();
							onMoveNext?.(todo.id, currentColumnId);
						}}
						aria-label="Move todo to next column"
					>
						<ArrowRight size={16} />
					</button>
				{/if}
				<button
					class="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-blue-500 dark:hover:bg-gray-700 dark:hover:text-blue-400"
					onclick={(e) => {
						e.stopPropagation();
						onEdit(currentTodo ?? todo, currentColumnId);
					}}
					aria-label="Edit todo"
				>
					<Pencil size={16} />
				</button>
				<button
					class="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-red-500 dark:hover:bg-gray-700 dark:hover:text-red-400"
					onclick={(e) => {
						e.stopPropagation();
						onDelete(todo.id, currentColumnId);
					}}
					aria-label="Delete todo"
				>
					<X size={16} />
				</button>
			</div>
		</div>
	{/snippet}
</FlexiWidget>
