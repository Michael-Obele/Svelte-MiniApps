<script lang="ts">
	import { onMount } from 'svelte';
	import { PersistedState } from '#lib/persisted-state/index.js';
	import {
		FlexiBoard,
		FlexiTarget,
		type FlexiBoardController,
		type FlexiTargetController,
		type FlexiWidgetController
	} from 'svelte-flexiboards';
	import { Plus, X, Edit, Check, HelpCircle } from '@lucide/svelte';
	import HowToUseDialog from '@/blocks/HowToUseDialog.svelte';
	import { todoListHowToUse } from './how-to-use-config';
	import TodoItem from '#lib/components/todo/todo-item.svelte';
	import * as Card from '#lib/components/ui/card/index.js';
	import * as AlertDialog from '#lib/components/ui/alert-dialog/index.js';
	import Button from '#lib/components/ui/button/button.svelte';
	import Input from '#lib/components/ui/input/input.svelte';
	import {
		todoStore,
		addColumn,
		updateColumnTitle,
		deleteColumn,
		addTodo,
		updateTodoText,
		deleteTodo,
		moveTodo,
		setEditingColumnTitle,
		setAddingTodo,
		setEditingTodo,
		resetUIState
	} from '#lib/stores/todo-store.svelte.js';
	import type { Column, Todo, SlotItemMap } from '#lib/types.js';

	// Reactive reference to the store's current value
	let todoState = $derived(todoStore.current);
	let columns = $derived(todoState.columns);
	let ui = $derived(todoState.ui);

	// How-to guide state
	let showHowToUseDialog = $state(false);
	let hasSeenGuide = new PersistedState<boolean>(todoListHowToUse.storageKey, false, {});

	// Keyboard event handlers for the edit modal
	function handleEditKeydown(e: KeyboardEvent) {
		if (e.key === 'Enter') {
			saveEdit();
		} else if (e.key === 'Escape') {
			cancelEdit();
		}
	}

	// Save the edited todo
	function saveEdit() {
		if (ui.editTodoId && ui.editColumnId && ui.editTodoText.trim()) {
			updateTodoText(ui.editColumnId, ui.editTodoId, ui.editTodoText);
			resetUIState();
		}
	}

	// Cancel the edit
	function cancelEdit() {
		resetUIState();
	}

	// Handle edit button click
	function handleEditTodo(todo: Todo, columnId: string) {
		setEditingTodo(columnId, todo.id, todo.text);
	}

	// Handle delete button click
	function handleDeleteTodo(todoId: string, columnId: string) {
		deleteTodo(columnId, todoId);
	}

	// Handle column title edit
	function editColumnName(columnId: string) {
		const column = columns.find((col) => col.id === columnId);
		if (column) {
			setEditingColumnTitle(columnId, column.title);
		}
	}

	// Save column title edit
	function saveColumnName() {
		if (ui.editingColumnId && ui.newTitle.trim()) {
			updateColumnTitle(ui.editingColumnId, ui.newTitle);
			resetUIState();
		}
	}

	// Handle column delete
	function handleDeleteColumn(columnId: string) {
		deleteColumn(columnId);
	}

	// Handle adding a new todo
	function handleAddTodo(columnId: string) {
		setAddingTodo(columnId);
	}

	// Save new todo
	function saveNewTodo() {
		if (ui.addingToColumnId && ui.newTodoText.trim()) {
			addTodo(ui.addingToColumnId, ui.newTodoText);
			resetUIState();
		}
	}

	// Drag-and-drop sync.
	// svelte-flexiboards 0.1.1 exposes no drop event or callback: its board moves
	// widgets between targets internally on pointerup (provider.moveWidget), and
	// FlexiWidgetController.target is reactive $state. The target instance carries
	// a runtime "key" (the FlexiTarget key prop = column id) even though the public
	// FlexiTargetController type omits it. So: register each widget on creation
	// (metadata: { todoId, columnId }), then mirror target changes into the store.
	// moveTodo appends to the destination column (the lib gives no drop index).
	let boardCtrl: FlexiBoardController | undefined;
	const targetCtrls = new Map<string, FlexiTargetController>();
	let widgets = $state<FlexiWidgetController[]>([]);
	const syncedColumnByTodo = new Map<string, string>();

	function registerWidget(widget: FlexiWidgetController) {
		const todoId = widget.metadata?.todoId as string | undefined;
		const columnId = widget.metadata?.columnId as string | undefined;
		if (!todoId || !columnId) return;
		syncedColumnByTodo.set(todoId, columnId);
		// Defer: onfirstcreate fires during FlexiWidget init (render phase).
		queueMicrotask(() => {
			if (!widgets.includes(widget)) widgets = [...widgets, widget];
		});
	}

	// Keyboard alternative to dragging: ask the board to move the widget to the
	// next column's target; the sync effect below mirrors that into the store.
	function handleMoveNext(todoId: string, columnId: string) {
		const cols = todoStore.current.columns;
		const next = cols[cols.findIndex((c) => c.id === columnId) + 1];
		if (!next) return;
		const widget = widgets.find((w) => w.metadata?.todoId === todoId);
		const to = targetCtrls.get(next.id);
		if (widget && to && boardCtrl) {
			boardCtrl.moveWidget(widget, widget.target, to);
		} else {
			moveTodo(columnId, next.id, todoId);
		}
	}

	$effect(() => {
		const storeTodoIds = new Set(
			todoStore.current.columns.flatMap((c) => c.todos.map((t) => t.id))
		);
		for (const widget of [...widgets]) {
			const todoId = widget.metadata?.todoId as string | undefined;
			if (!todoId) continue;
			if (!storeTodoIds.has(todoId)) {
				// Todo (or its column) was deleted in the store: remove the now-zombie widget.
				widgets = widgets.filter((w) => w !== widget);
				syncedColumnByTodo.delete(todoId);
				if (widget.target) widget.delete();
				continue;
			}
			const targetKey = (widget.target as unknown as { key?: string } | undefined)?.key;
			const prev = syncedColumnByTodo.get(todoId);
			if (targetKey && prev && targetKey !== prev) {
				syncedColumnByTodo.set(todoId, targetKey);
				moveTodo(prev, targetKey, todoId);
			}
		}
	});

	// Show how-to guide for new users
	onMount(() => {
		if (!hasSeenGuide.current) {
			showHowToUseDialog = true;
		}
	});

	// Theme classes for styling
	const themeClasses = {
		target:
			'bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-sm w-80 h-full flex flex-col'
	};
</script>

<div class="flex h-full w-full flex-col p-4">
	<div class="mb-6 flex items-center justify-between">
		<h1 class="text-2xl font-bold dark:text-white">Todo List</h1>
		<div class="flex gap-2">
			<Button variant="outline" onclick={() => (showHowToUseDialog = true)} size="sm">
				<HelpCircle class="mr-2 size-4" />
				<span class="hidden sm:inline">How to Use</span>
				<span class="sm:hidden">Help</span>
			</Button>
			<Button onclick={() => addColumn()}>
				<Plus class="mr-2" size={16} />
				Add Column
			</Button>
		</div>
	</div>

	<div class="flex-1 overflow-x-auto">
		<FlexiBoard
			class="flex min-h-[calc(100vh-200px)] gap-4 p-4"
			onfirstcreate={(b) => {
				boardCtrl = b;
			}}
		>
			{#each columns as column (column?.id)}
				<div>
					<Card.Root class={themeClasses.target}>
						<Card.Header class="flex items-center justify-between p-2">
							{#if ui.titleEditing && ui.editingColumnId === column?.id}
								<div class="flex w-full items-center">
									<Input
										value={ui.newTitle}
										onchange={(e) => {
											todoStore.current = {
												...todoStore.current,
												ui: {
													...todoStore.current.ui,
													newTitle: e.currentTarget.value
												}
											};
										}}
										onkeydown={(e) => {
											if (e.key === 'Enter') {
												saveColumnName();
											} else if (e.key === 'Escape') {
												resetUIState();
											}
										}}
										class="flex-1"
									/>
									<Button
										variant="ghost"
										size="icon"
										onclick={() => saveColumnName()}
										aria-label="Save column title"
										class="ml-2"
									>
										<Check size={16} />
									</Button>
									<Button
										variant="ghost"
										size="icon"
										onclick={() => resetUIState()}
										aria-label="Cancel editing column title"
										class="ml-1"
									>
										<X size={16} />
									</Button>
								</div>
							{:else}
								<div class="flex w-full items-center justify-between">
									<div class="flex items-center">
										<h3 class="mr-2 text-lg font-medium">{column?.title}</h3>
										<span class="text-sm text-gray-500">
											{#if column?.todos?.length > 0}
												<span class="font-medium text-green-500">
													{column?.todos?.filter((t) => t.completed).length}
												</span>/{column?.todos?.length}
											{:else}
												0/0
											{/if}
										</span>
									</div>
									<div class="flex">
										<Button
											variant="ghost"
											size="icon"
											onclick={() => column?.id && editColumnName(column.id)}
											aria-label="Edit column title"
										>
											<Edit size={16} />
										</Button>
										<Button
											variant="ghost"
											size="icon"
											onclick={() => column?.id && handleDeleteColumn(column.id)}
											aria-label="Delete column"
										>
											<X size={16} />
										</Button>
									</div>
								</div>
							{/if}
						</Card.Header>

						<FlexiTarget
							key={column?.id || 'empty-column'}
							onfirstcreate={(t) => {
								targetCtrls.set(column?.id || '', t);
							}}
							class={`min-h-[100px] flex-1 overflow-y-auto transition-all duration-300 ${
								column?.todos?.some((t) => t.completed) ? 'bg-green-50/20 dark:bg-green-900/10' : ''
							}`}
						>
							{#each column?.todos || [] as todo (todo.id)}
								<TodoItem
									{todo}
									columnId={column?.id || ''}
									onEdit={handleEditTodo}
									onDelete={handleDeleteTodo}
									onMoveNext={handleMoveNext}
									onfirstcreate={registerWidget}
								/>
							{/each}
						</FlexiTarget>

						<div class="p-2">
							{#if ui.addingTodo && ui.addingToColumnId === column?.id}
								<div class="mt-2 flex items-center">
									<Input
										value={ui.newTodoText}
										placeholder="Enter todo text..."
										onchange={(e) => {
											todoStore.current = {
												...todoStore.current,
												ui: {
													...todoStore.current.ui,
													newTodoText: e.currentTarget.value
												}
											};
										}}
										onkeydown={(e) => {
											if (e.key === 'Enter') {
												saveNewTodo();
											} else if (e.key === 'Escape') {
												resetUIState();
											}
										}}
										class="flex-1"
									/>
									<Button
										variant="ghost"
										size="icon"
										onclick={() => saveNewTodo()}
										aria-label="Save new todo"
										class="ml-2"
									>
										<Check size={16} />
									</Button>
									<Button
										variant="ghost"
										size="icon"
										onclick={() => resetUIState()}
										aria-label="Cancel adding todo"
										class="ml-1"
									>
										<X size={16} />
									</Button>
								</div>
							{:else}
								<Button
									variant="outline"
									class="mt-2 w-full"
									onclick={() => column?.id && handleAddTodo(column.id)}
								>
									<Plus size={16} class="mr-2" />
									Add Todo
								</Button>
							{/if}
						</div>
					</Card.Root>
				</div>
			{/each}
		</FlexiBoard>
	</div>
</div>

<!-- Edit Todo Modal -->
{#if ui.editing}
	<AlertDialog.Root open={ui.editing}>
		<AlertDialog.Content>
			<AlertDialog.Header>
				<AlertDialog.Title>Edit Todo</AlertDialog.Title>
				<AlertDialog.Description>
					<Input
						value={ui.editTodoText}
						onchange={(e) => {
							todoStore.current = {
								...todoStore.current,
								ui: {
									...todoStore.current.ui,
									editTodoText: e.currentTarget.value
								}
							};
						}}
						onkeydown={handleEditKeydown}
						class="mb-4 w-full"
					/>
				</AlertDialog.Description>
			</AlertDialog.Header>
			<AlertDialog.Footer>
				<AlertDialog.Cancel onclick={cancelEdit}>Cancel</AlertDialog.Cancel>
				<AlertDialog.Action onclick={saveEdit}>Save</AlertDialog.Action>
			</AlertDialog.Footer>
		</AlertDialog.Content>
	</AlertDialog.Root>
{/if}

<HowToUseDialog
	bind:open={showHowToUseDialog}
	onClose={() => (hasSeenGuide.current = true)}
	title={todoListHowToUse.title}
	description={todoListHowToUse.description}
	tabs={todoListHowToUse.tabs}
	showFooterHelpText={todoListHowToUse.showFooterHelpText}
/>
