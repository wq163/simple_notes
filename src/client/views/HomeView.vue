<template>
  <div ref="workspaceRef" class="workspace-view" :style="{ '--notes-list-width': listWidth + 'px' }">
    <!-- Left Pane: Notes List -->
    <div
      ref="notesListPaneRef"
      class="notes-list-pane"
      id="notes-list-pane"
      :class="{
        'mobile-hidden': isEditorOpen,
        'flat-list-pane': settingsStore.noteListStyle === 'flat',
      }"
    >
      <h1 class="sr-only">{{ pageTitle }}</h1>
      <div v-if="isTrash && !notesStore.loading && notesStore.notes.length > 0" class="trash-list-actions">
        <button class="btn btn-danger-ghost btn-sm trash-empty-btn" :disabled="restoring" @click="emptyTrash">
          <Trash2 :size="15" :stroke-width="1.75" aria-hidden="true" />
          清空回收站
        </button>
      </div>

      <!-- Loading Skeleton -->
      <div
        v-if="notesStore.loading"
        class="notes-skeleton"
        :class="{ 'flat-list': settingsStore.noteListStyle === 'flat' }"
        aria-label="加载笔记列表"
      >
        <div v-for="item in 4" :key="item" class="skeleton-card">
          <span class="skeleton-bar skeleton-title" :style="{ width: `${62 + (item % 3) * 11}%` }"></span>
          <span class="skeleton-bar skeleton-line"></span>
          <span class="skeleton-bar skeleton-line short"></span>
          <div class="skeleton-footer">
            <span class="skeleton-bar skeleton-meta"></span>
            <span class="skeleton-bar skeleton-time"></span>
          </div>
        </div>
      </div>

      <!-- Notes List -->
      <div v-else-if="notesStore.notes.length > 0" class="notes-grid" :class="{ 'flat-list': settingsStore.noteListStyle === 'flat' }">
        <template v-for="section in noteSections" :key="section.label">
          <div class="section-label">{{ section.label }}</div>
          <article
            v-for="note in section.notes"
            :key="note.id"
            class="note-card card"
            :class="{ pinned: note.isPinned, selected: selectedNoteId === note.id }"
          >
            <button class="note-card-open" @click="openNote(note)" :aria-current="selectedNoteId === note.id ? 'true' : undefined">
              <div class="note-card-header">
                <Pin v-if="note.isPinned" class="pin-icon" :size="14" :stroke-width="1.75" aria-hidden="true" />
                <h3 class="note-title">{{ note.title }}</h3>
              </div>
              <p class="note-preview">{{ note.preview || '空笔记' }}</p>
              <div class="note-card-footer">
                <span class="note-category">{{ note.categoryName }}</span>
                <div v-if="note.tags.length" class="note-tags">
                  <span v-for="tag in note.tags.slice(0, 3)" :key="tag.id" class="note-tag-chip">
                    #{{ tag.name }}
                  </span>
                </div>
                <span class="note-time tabular-nums">{{ formatTime(note.updatedAt) }}</span>
              </div>
            </button>
            <div class="note-actions desktop-only">
              <button
                class="btn btn-ghost btn-icon btn-sm"
                @click="togglePin(note)"
                :title="note.isPinned ? '取消置顶' : '置顶'"
                :aria-label="note.isPinned ? '取消置顶' : '置顶'"
              >
                <component :is="note.isPinned ? PinOff : Pin" :size="15" :stroke-width="1.75" aria-hidden="true" />
              </button>
              <button
                class="btn btn-danger-ghost btn-icon btn-sm"
                @click="deleteNote(note)"
                title="删除"
                aria-label="删除"
              >
                <Trash2 :size="15" :stroke-width="1.75" aria-hidden="true" />
              </button>
            </div>
            <details class="note-more mobile-only" name="note-actions">
              <summary class="btn btn-ghost btn-icon" :aria-label="`笔记操作：${note.title}`">
                <Ellipsis :size="18" :stroke-width="1.75" aria-hidden="true" />
              </summary>
              <div class="note-more-actions">
                <button type="button" class="btn btn-ghost" @click="onMobilePin(note, $event)">
                  <component :is="note.isPinned ? PinOff : Pin" :size="16" :stroke-width="1.75" aria-hidden="true" />
                  {{ note.isPinned ? '取消置顶' : '置顶' }}
                </button>
                <button type="button" class="btn btn-danger-ghost" @click="onMobileDelete(note, $event)">
                  <Trash2 :size="16" :stroke-width="1.75" aria-hidden="true" />
                  删除
                </button>
              </div>
            </details>
          </article>
        </template>

        <!-- Trash: no grouping, show all with restore button -->
        <template v-if="isTrash">
          <article
            v-for="note in notesStore.notes"
            :key="note.id"
            class="note-card card"
            :class="{ selected: selectedNoteId === note.id }"
          >
            <button
              type="button"
              class="note-card-open trash-card-open"
              :aria-current="selectedNoteId === note.id ? 'true' : undefined"
              @click="openNote(note)"
            >
              <div class="note-card-header">
                <h3 class="note-title">{{ note.title }}</h3>
              </div>
              <p class="note-preview">{{ note.preview || '空笔记' }}</p>
              <div class="note-card-footer">
                <span class="note-category">{{ note.categoryName }}</span>
                <span class="note-time tabular-nums">{{ formatTime(note.updatedAt) }}</span>
              </div>
            </button>
            <div class="note-actions trash-actions">
              <button class="btn btn-ghost btn-icon btn-sm" :disabled="restoring" @click="restoreNote(note.id)" title="恢复" aria-label="恢复">
                <RotateCcw :size="15" :stroke-width="1.75" aria-hidden="true" />
              </button>
              <button class="btn btn-danger-ghost btn-icon btn-sm" :disabled="restoring" @click="deleteNote(note)" title="永久删除" aria-label="永久删除">
                <Trash2 :size="15" :stroke-width="1.75" aria-hidden="true" />
              </button>
            </div>
          </article>
        </template>
      </div>

      <!-- Empty State -->
      <div v-else class="empty-state">
        <div class="empty-state-icon-wrap" aria-hidden="true">
          <Trash2 v-if="isTrash" :size="24" :stroke-width="1.5" />
          <NotebookPen v-else :size="24" :stroke-width="1.5" />
        </div>
        <p class="empty-state-text">
          {{ isTrash ? '回收站是空的' : isSearch ? '没有找到匹配的笔记' : '还没有笔记' }}
        </p>
        <router-link v-if="!isTrash && !isSearch" :to="newNoteTarget" class="btn btn-primary btn-sm">
          <Plus :size="15" :stroke-width="2" aria-hidden="true" />
          创建第一条笔记
        </router-link>
      </div>
    </div> <!-- Close notes-list-pane -->

    <!-- Drag Resizer -->
    <div
      class="pane-resizer"
      :class="{ resizing: isResizing }"
      role="separator"
      tabindex="0"
      aria-label="调整笔记列表宽度"
      aria-controls="notes-list-pane"
      aria-orientation="vertical"
      :aria-valuemin="notesListMinWidth"
      :aria-valuemax="maxListWidth"
      :aria-valuenow="listWidth"
      @mousedown.prevent="startResize"
      @keydown.left.prevent="resizeListBy(-16)"
      @keydown.right.prevent="resizeListBy(16)"
    ></div>

    <!-- Right Pane: Editor or Desktop Dashboard -->
    <div class="editor-pane" :class="{ 'mobile-hidden': !isEditorOpen, 'mobile-editing': isEditorOpen }">
      <NoteEditorView
        v-if="isEditorOpen"
        ref="editorRef"
        :key="editorKey"
        :restoring="restoring"
        @restore="restoreNote"
      />
      <div v-else-if="isTrash" class="empty-editor-state">
        <div class="empty-editor-badge" aria-hidden="true">
          <NotebookPen :size="28" :stroke-width="1.5" />
        </div>
        <h2 class="empty-editor-title">查看回收站笔记</h2>
        <p class="empty-editor-desc">选择一条笔记查看正文。</p>
      </div>
      <WorkspaceDashboard
        v-else
        :notes="notesStore.notes"
        :scope-label="pageTitle"
        :new-note-target="newNoteTarget"
        @open-note="openNote"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, ref, watch, inject, nextTick } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { Ellipsis, NotebookPen, Pin, PinOff, Plus, RotateCcw, Trash2 } from '@lucide/vue';
import { useNotesStore, type NoteListItem } from '@/stores/notes';
import { useSettingsStore } from '@/stores/settings';
import type { ConfirmFn } from '@/composables/useConfirm';
import NoteEditorView from '@/views/NoteEditorView.vue';
import WorkspaceDashboard from '@/components/WorkspaceDashboard.vue';

const route = useRoute();
const router = useRouter();
const notesStore = useNotesStore();
const settingsStore = useSettingsStore();
const showToast = inject<(msg: string, type: string) => void>('showToast')!;
const confirmAction = inject<ConfirmFn>('confirmAction')!;
const editorRef = ref<{ flushSave: (showErrorFeedback?: boolean) => Promise<boolean> } | null>(null);
const restoring = ref(false);

const isTrash = computed(() => route.name === 'Trash');
const isSearch = computed(() => route.name === 'Search');
const isNotebook = computed(() => route.name === 'Notebook');
const selectedNoteId = computed(() => route.query.noteId as string | undefined);
const isEditorOpen = computed(() => !!route.query.noteId || !!route.query.newNote);
const newNoteTarget = computed(() => ({
  path: route.path,
  query: { ...route.query, noteId: undefined, newNote: 'true' },
}));
const editorKey = computed(() => selectedNoteId.value
  || `new-${String(route.name)}-${String(route.params.id || '')}`);
const listContextKey = computed(() => JSON.stringify([
  route.name,
  route.params.id || '',
  route.query.q || '',
]));
const listScrollPositions = new Map<string, number>();

const noteSections = computed(() => isTrash.value ? [] : [
  { label: '置顶', notes: notesStore.notes.filter(note => note.isPinned) },
  { label: '最近', notes: notesStore.notes.filter(note => !note.isPinned) },
].filter(section => section.notes.length));

const pageTitle = computed(() => {
  if (isTrash.value) return '回收站';
  if (isSearch.value) return `搜索: ${route.query.q || ''}`;
  if (isNotebook.value) {
    const notebook = notesStore.notebooks.find(item => item.id === route.params.id);
    return notebook?.name || '笔记本';
  }
  if (route.name === 'Category') {
    const cat = notesStore.categories.find(c => c.id === route.params.id);
    return cat?.name || '分类';
  }
  if (route.name === 'Tag') {
    const tag = notesStore.tags.find(t => t.id === route.params.id);
    return `# ${tag?.name || '标签'}`;
  }
  return '首页';
});

function formatTime(dateStr: string): string {
  const d = new Date(dateStr + 'Z');
  const now = new Date();
  const diff = now.getTime() - d.getTime();
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);

  if (minutes < 1) return '刚刚';
  if (minutes < 60) return `${minutes}分钟前`;
  if (hours < 24) return `${hours}小时前`;
  if (days < 7) return `${days}天前`;
  return d.toLocaleDateString('zh-CN');
}

async function loadNotes() {
  if (isTrash.value) {
    await notesStore.fetchNotes({ trash: true });
  } else if (isSearch.value) {
    await notesStore.fetchNotes({ search: route.query.q as string });
  } else if (isNotebook.value) {
    await notesStore.fetchNotes({ notebookId: route.params.id as string });
  } else if (route.name === 'Category') {
    await notesStore.fetchNotes({ categoryId: route.params.id as string });
  } else if (route.name === 'Tag') {
    await notesStore.fetchNotes({ tagId: route.params.id as string });
  } else {
    await notesStore.fetchNotes();
  }
}

async function openNote(note: NoteListItem) {
  rememberListScroll();
  await router.push({ path: route.path, query: { ...route.query, noteId: note.id, newNote: undefined } });
  void restoreListScroll();
}

async function closeSelectedNote(id = selectedNoteId.value) {
  if (!id || selectedNoteId.value !== id) return;
  await router.replace({
    path: route.path,
    query: { ...route.query, noteId: undefined, newNote: undefined },
  });
}

function rememberListScroll() {
  if (!notesListPaneRef.value) return;
  listScrollPositions.set(listContextKey.value, notesListPaneRef.value.scrollTop);
}

async function restoreListScroll() {
  const savedPosition = listScrollPositions.get(listContextKey.value);
  if (savedPosition === undefined) return;
  await nextTick();
  let attempts = 0;
  const applyPosition = () => {
    const pane = notesListPaneRef.value;
    if (!pane || attempts >= 30) return;
    if (getComputedStyle(pane).display === 'none') return;
    attempts++;
    pane.scrollTop = savedPosition;
    if (Math.abs(pane.scrollTop - savedPosition) > 1) {
      requestAnimationFrame(applyPosition);
    }
  };
  requestAnimationFrame(applyPosition);
}

function closeDetailsMenu(event: Event) {
  const details = (event.currentTarget as HTMLElement | null)?.closest('details');
  if (details) details.open = false;
}

async function onMobilePin(note: NoteListItem, event: Event) {
  closeDetailsMenu(event);
  await togglePin(note);
}

async function onMobileDelete(note: NoteListItem, event: Event) {
  closeDetailsMenu(event);
  await deleteNote(note);
}

async function togglePin(note: NoteListItem) {
  try {
    await notesStore.togglePin(note.id);
    await loadNotes();
  } catch {
    showToast('操作失败', 'error');
  }
}

async function deleteNote(note: NoteListItem) {
  const confirmed = await confirmAction({
    title: isTrash.value ? '永久删除笔记' : '移入回收站',
    message: isTrash.value
      ? `确定永久删除“${note.title}”？此操作不可恢复。`
      : `确定将“${note.title}”移入回收站？你可以在回收站中随时恢复。`,
    confirmText: isTrash.value ? '永久删除' : '移入回收站',
    danger: true,
  });
  if (!confirmed) return;

  try {
    if (selectedNoteId.value === note.id && editorRef.value) {
      const saved = await editorRef.value.flushSave();
      if (!saved) {
        showToast('保存失败，已取消删除', 'error');
        return;
      }
    }
    await notesStore.deleteNote(note.id, isTrash.value);
    await closeSelectedNote(note.id);
    await loadNotes();
    showToast(isTrash.value ? '已永久删除' : '已移入回收站', 'success');
  } catch {
    showToast('删除失败', 'error');
  }
}

async function restoreNote(id: string) {
  if (restoring.value) return;
  restoring.value = true;
  try {
    await notesStore.restoreNote(id);
    await closeSelectedNote(id);
    await loadNotes();
    showToast('笔记已恢复', 'success');
  } catch {
    showToast('恢复失败', 'error');
  } finally {
    restoring.value = false;
  }
}

async function emptyTrash() {
  const confirmed = await confirmAction({
    title: '清空回收站',
    message: '确定要清空回收站吗？其中的所有笔记将被永久删除，无法恢复。',
    confirmText: '全部永久删除',
    danger: true,
  });
  if (!confirmed) return;
  try {
    await notesStore.emptyTrash();
    if (isTrash.value) await closeSelectedNote();
    await loadNotes();
    showToast('回收站已清空', 'success');
  } catch {
    showToast('清空操作失败', 'error');
  }
}

// Resizer logic
const workspaceRef = ref<HTMLElement>();
const notesListPaneRef = ref<HTMLElement>();
const notesListMinWidth = 250;
const notesListMaxWidth = 800;
const editorMinWidth = 380;
const workspaceWidth = ref(window.innerWidth);
const preferredListWidth = ref(parseInt(localStorage.getItem('notesListWidth') || '', 10) || 340);
const maxListWidth = computed(() => Math.max(notesListMinWidth, Math.min(notesListMaxWidth, workspaceWidth.value - editorMinWidth)));
const listWidth = computed(() => clampListWidth(preferredListWidth.value));
const isResizing = ref(false);
let resizeStart: { x: number; width: number } | null = null;
let workspaceObserver: ResizeObserver | undefined;

function clampListWidth(width: number) {
  return Math.max(notesListMinWidth, Math.min(maxListWidth.value, width));
}

function startResize(event: MouseEvent) {
  if (event.button !== 0) return;
  resizeStart = { x: event.clientX, width: listWidth.value };
  isResizing.value = true;
  document.body.style.cursor = 'col-resize';
  document.body.style.userSelect = 'none';
}

function onMouseMove(e: MouseEvent) {
  if (!resizeStart) return;
  preferredListWidth.value = clampListWidth(resizeStart.width + e.clientX - resizeStart.x);
}

function finishResize() {
  if (!resizeStart) return;
  if (listWidth.value !== resizeStart.width) {
    localStorage.setItem('notesListWidth', listWidth.value.toString());
  }
  resizeStart = null;
  isResizing.value = false;
  document.body.style.cursor = '';
  document.body.style.userSelect = '';
}

function resizeListBy(delta: number) {
  preferredListWidth.value = clampListWidth(listWidth.value + delta);
  localStorage.setItem('notesListWidth', listWidth.value.toString());
}

onMounted(() => {
  const workspace = workspaceRef.value;
  if (workspace) {
    workspaceWidth.value = workspace.clientWidth;
    workspaceObserver = new ResizeObserver(() => { workspaceWidth.value = workspace.clientWidth; });
    workspaceObserver.observe(workspace);
  }
  window.addEventListener('mousemove', onMouseMove);
  window.addEventListener('mouseup', finishResize);
  loadNotes();
});

onBeforeUnmount(() => {
  finishResize();
  workspaceObserver?.disconnect();
  window.removeEventListener('mousemove', onMouseMove);
  window.removeEventListener('mouseup', finishResize);
});

watch(
  [() => route.name, () => route.params.id, () => route.query.q],
  loadNotes,
);
watch(isEditorOpen, (open, wasOpen) => {
  if (!open && wasOpen) void restoreListScroll();
});
</script>

<style scoped>
.workspace-view {
  display: flex;
  height: 100%;
  overflow: hidden;
  gap: 0;
}

.notes-list-pane {
  flex: none;
  display: flex;
  flex-direction: column;
  overflow-y: auto;
  background: var(--color-bg-primary);
  scrollbar-width: none;
}

@supports not (scrollbar-width: none) {
  .notes-list-pane::-webkit-scrollbar {
    display: none;
  }
}

.pane-resizer {
  display: none;
}

.editor-pane {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
  background: var(--color-bg-secondary);
  overflow: hidden;
}

.empty-editor-state {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: var(--spacing-xl);
  text-align: center;
  color: var(--color-text-muted);
  background: var(--color-bg-secondary);
}

.empty-editor-badge {
  width: 60px;
  height: 60px;
  border-radius: var(--radius-lg);
  background: var(--color-accent-light);
  color: var(--color-accent);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  margin-bottom: var(--spacing-md);
}

.empty-editor-title {
  font-size: var(--font-size-lg);
  font-weight: 600;
  color: var(--color-text-primary);
  margin-bottom: 6px;
}

.empty-editor-desc {
  max-width: 280px;
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
  line-height: 1.55;
  margin-bottom: var(--spacing-lg);
}

/* Skeleton Loader */
.notes-skeleton {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.skeleton-card {
  padding: 13px 14px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--color-border-light);
  background: var(--color-bg-card);
  display: flex;
  flex-direction: column;
  gap: 9px;
}

.notes-skeleton.flat-list {
  gap: 0;
  background: var(--color-bg-card);
}

.notes-skeleton.flat-list .skeleton-card {
  border: 0;
  border-radius: 0;
  border-bottom: 1px solid var(--color-border-light);
}

.skeleton-title {
  height: 15px;
}

.skeleton-line {
  height: 12px;
  width: 94%;
}

.skeleton-line.short {
  width: 68%;
}

.skeleton-footer {
  display: flex;
  justify-content: space-between;
  margin-top: 2px;
}

.skeleton-meta {
  width: 56px;
  height: 11px;
}

.skeleton-time {
  width: 44px;
  height: 11px;
}

.notes-grid {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.note-card {
  position: relative;
  overflow: hidden;
  border: 1px solid var(--color-border-light);
  border-radius: var(--radius-sm);
  background: var(--color-bg-card);
  box-shadow: none;
  transition: background-color var(--transition-fast), border-color var(--transition-fast), box-shadow var(--transition-fast);
}

.note-card:hover {
  border-color: var(--color-border);
  background: var(--color-bg-card);
}

.note-card.selected {
  border-color: var(--color-card-selected-border);
  background: var(--color-card-selected-bg);
}

.note-card-open {
  width: 100%;
  padding: 13px 14px;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.note-card-open:focus-visible {
  outline-offset: -3px;
}

.note-card-header {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  margin-bottom: 5px;
  padding-right: 76px;
}

.pin-icon {
  color: var(--color-accent);
  margin-top: 4px;
  flex-shrink: 0;
}

.note-title {
  flex: 1;
  font-size: 0.9375rem;
  font-weight: 600;
  color: var(--color-text-primary);
  line-height: 1.4;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.note-card-open:not(.trash-card-open) .note-title {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  white-space: normal;
  overflow-wrap: anywhere;
}

.note-actions {
  position: absolute;
  top: 10px;
  right: 10px;
  display: flex;
  gap: 2px;
  opacity: 0;
  transition: opacity var(--transition-fast);
}

.note-card:hover .note-actions,
.note-card:focus-within .note-actions,
.note-actions.trash-actions {
  opacity: 1;
}

.note-preview {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  color: var(--color-text-secondary);
  font-size: var(--font-size-xs);
  line-height: 1.55;
  max-height: 3.1em;
  overflow: hidden;
  margin-bottom: 9px;
}

.note-card-footer {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.note-category {
  font-size: 11px;
  color: var(--color-text-muted);
  max-width: 40%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.note-tags {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
  overflow: hidden;
}

.note-tag-chip {
  font-size: 11px;
  color: var(--color-text-muted);
  background: transparent;
  border: 1px solid var(--color-border-light);
  border-radius: var(--radius-full);
  padding: 0 6px;
  line-height: 1.55;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.note-card.selected .note-tag-chip {
  border-color: var(--color-border);
  color: var(--color-text-secondary);
}

.note-time {
  font-size: 11px;
  color: var(--color-text-muted);
  margin-left: auto;
  white-space: nowrap;
  transition: opacity var(--transition-fast);
}

.note-card.pinned {
  box-shadow: inset 2.5px 0 0 var(--color-accent);
}

.section-label {
  font-size: 11px;
  color: var(--color-text-muted);
  font-weight: 600;
  line-height: 1rem;
  letter-spacing: 0.05em;
}

/* Match flat-list section row height (6px + 1rem + 6px) in card mode */
.notes-grid:not(.flat-list) .section-label {
  padding: 0 15px;
  margin: -2px 0;
}

.notes-grid.flat-list {
  gap: 0;
  background: var(--color-bg-card);
}

.notes-grid.flat-list .section-label {
  margin: 0;
  padding: 6px 14px;
  background: var(--color-bg-primary);
  border-bottom: 1px solid var(--color-border-light);
}

.flat-list .note-card {
  border: 0;
  border-radius: 0;
  background: transparent;
}

.flat-list .note-card.pinned {
  box-shadow: none;
}

.flat-list .note-card + .note-card {
  border-top: 1px solid var(--color-border-light);
}

.flat-list .note-card:hover {
  background: var(--color-bg-hover);
}

.flat-list .note-card.selected {
  background: var(--color-accent-light);
  box-shadow: inset 3px 0 0 var(--color-accent);
}

.trash-list-actions {
  display: flex;
  justify-content: flex-end;
  padding: 0 0 8px;
}

.trash-empty-btn {
  color: var(--color-danger);
}

/* Minimal style: pure white/charcoal canvas + borderless soft gray cards + crisp contrast */
:global([data-style="minimal"]) .notes-skeleton:not(.flat-list) .skeleton-card {
  border-color: transparent;
  border-radius: 12px;
}

:global([data-style="minimal"]) .notes-grid:not(.flat-list) .note-card {
  border-color: transparent;
  border-radius: 12px;
  background: var(--color-bg-card);
}

:global([data-style="minimal"]) .notes-grid:not(.flat-list) .note-card.pinned {
  box-shadow: none;
}

:global([data-style="minimal"]) .notes-grid:not(.flat-list) .note-card:hover:not(.selected) {
  border-color: transparent;
  background: var(--color-bg-hover);
}

:global([data-style="minimal"]) .notes-grid:not(.flat-list) .note-card.selected {
  background: var(--color-card-selected-bg);
  border-color: var(--color-card-selected-border);
  box-shadow: 0 2px 8px var(--color-shadow);
}

:global([data-style="minimal"]) .note-title {
  font-weight: 650;
  letter-spacing: -0.015em;
}

:global([data-style="minimal"]) .note-tag-chip {
  border-color: transparent;
  background: rgba(17, 17, 20, 0.05);
}

:global([data-style="minimal"][data-theme="dark"]) .note-tag-chip {
  background: rgba(255, 255, 255, 0.07);
}

:global([data-style="minimal"]) .notes-list-pane.flat-list-pane,
:global([data-style="minimal"]) .notes-grid.flat-list,
:global([data-style="minimal"]) .notes-skeleton.flat-list {
  background: var(--color-bg-primary);
}

:global([data-style="minimal"]) .notes-skeleton.flat-list .skeleton-card {
  background: transparent;
}

:global([data-style="minimal"]) .notes-grid.flat-list .section-label {
  background: var(--color-bg-primary);
}

:global([data-style="minimal"]) .flat-list .note-card:hover {
  background: var(--color-surface-subtle);
}

:global([data-style="minimal"]) .flat-list .note-card.selected {
  background: var(--color-surface-subtle);
  box-shadow: inset 2.5px 0 0 var(--color-accent);
}

@media (max-width: 768px) {
  .workspace-view {
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
  }

  .notes-list-pane {
    max-width: none !important;
    width: auto !important;
    border-right: none;
    padding: 10px;
    flex: 1;
    min-height: 0;
    padding-bottom: calc(88px + env(safe-area-inset-bottom, 0px));
  }

  .notes-list-pane.flat-list-pane {
    padding: 0;
    padding-bottom: calc(88px + env(safe-area-inset-bottom, 0px));
    background: var(--color-bg-card);
  }

  :global([data-style="minimal"]) .notes-list-pane.flat-list-pane {
    background: var(--color-bg-primary);
  }

  .flat-list-pane .trash-list-actions {
    padding: 10px 10px 6px;
  }

  .notes-grid:not(.flat-list) .section-label:first-child {
    margin-top: -4px;
  }

  .editor-pane.mobile-editing {
    flex: 1;
    border-radius: 0;
    height: 100%;
  }

  .mobile-hidden {
    display: none !important;
  }

  .note-actions {
    opacity: 1;
  }

  .note-card-open:not(.trash-card-open) .note-card-header {
    padding-right: 36px;
  }

  .trash-card-open {
    padding-bottom: 6px;
  }

  .trash-card-open .note-card-header {
    padding-right: 0;
  }

  .note-actions.trash-actions {
    position: static;
    justify-content: flex-end;
    padding: 2px 10px 8px;
    gap: 6px;
  }

  .note-more summary {
    position: absolute;
    top: 2px;
    right: 2px;
    width: 44px;
    height: 44px;
    list-style: none;
  }

  .note-more summary::-webkit-details-marker {
    display: none;
  }

  .note-more[open] summary {
    color: var(--color-accent);
    background: var(--color-accent-light);
  }

  .note-more-actions {
    display: flex;
    justify-content: flex-end;
    gap: 6px;
    padding: 0 10px 8px;
  }

  .note-more-actions .btn {
    min-height: 40px;
  }

  .note-actions {
    top: 8px;
    right: 8px;
    gap: 6px;
  }

  .desktop-only {
    display: none !important;
  }
}

@media (min-width: 769px) {
  .workspace-view {
    position: relative;
    display: grid;
    grid-template-columns: var(--notes-list-width) minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr);
    gap: 0;
  }

  .notes-list-pane {
    padding: 12px;
  }

  .notes-list-pane.flat-list-pane {
    padding: 0;
    background: var(--color-bg-card);
  }

  :global([data-style="minimal"]) .notes-list-pane.flat-list-pane {
    background: var(--color-bg-primary);
  }

  .flat-list-pane .trash-list-actions {
    padding: 10px 12px 6px;
  }

  .notes-grid:not(.flat-list) .section-label:first-child {
    margin-top: -6px;
  }

  .pane-resizer {
    display: block;
    position: absolute;
    inset: 0 auto 0 var(--notes-list-width);
    width: 10px;
    transform: translateX(-50%);
    cursor: col-resize;
    z-index: 10;
  }

  .pane-resizer::before {
    content: '';
    position: absolute;
    inset: 0 auto 0 50%;
    width: 1px;
    background: var(--color-border-light);
    transition: background-color var(--transition-fast), width var(--transition-fast);
  }

  .pane-resizer:hover::before,
  .pane-resizer:focus-visible::before,
  .pane-resizer.resizing::before {
    width: 2px;
    background: var(--color-accent);
  }

  .note-card-open {
    padding-bottom: 10px;
  }

  .note-card-header {
    padding-right: 0;
  }

  .note-card-footer {
    min-height: 28px;
  }

  .trash-card-open .note-card-footer {
    padding-right: 68px;
  }

  .note-card:hover .note-card-open:not(.trash-card-open) .note-time,
  .note-card:focus-within .note-card-open:not(.trash-card-open) .note-time {
    opacity: 0;
  }

  .note-actions.desktop-only,
  .note-actions.trash-actions {
    top: auto;
    bottom: 10px;
    right: 8px;
  }

  .note-actions.desktop-only {
    padding-left: 6px;
    border-radius: 6px;
    background: var(--color-bg-card);
  }

  .note-card.selected .note-actions.desktop-only {
    background: var(--color-card-selected-bg);
  }

  .flat-list .note-card:hover .note-actions.desktop-only {
    background: var(--color-bg-hover);
  }

  .flat-list .note-card.selected .note-actions.desktop-only {
    background: var(--color-accent-light);
  }

  :global([data-style="minimal"]) .notes-grid:not(.flat-list) .note-card:hover:not(.selected) .note-actions.desktop-only {
    background: var(--color-bg-hover);
  }

  :global([data-style="minimal"]) .notes-grid:not(.flat-list) .note-card.selected .note-actions.desktop-only {
    background: var(--color-card-selected-bg);
  }

  :global([data-style="minimal"]) .flat-list .note-card:hover .note-actions.desktop-only,
  :global([data-style="minimal"]) .flat-list .note-card.selected .note-actions.desktop-only {
    background: var(--color-surface-subtle);
  }

  .note-actions.desktop-only .btn,
  .note-actions.trash-actions .btn {
    width: 28px;
    height: 28px;
    padding: 0;
  }

  .editor-pane {
    padding: 0;
  }

  .mobile-only {
    display: none !important;
  }
}
</style>
