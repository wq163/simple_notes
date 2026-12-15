<template>
  <div class="editor-view">
    <div class="editor-header">
      <button class="btn btn-ghost back-btn" aria-label="返回笔记列表" @click="goBack">
        <ArrowLeft :size="18" :stroke-width="1.75" aria-hidden="true" />
      </button>

      <div class="editor-meta">
        <span v-if="readOnly" class="save-status">回收站 · 只读</span>
        <CustomSelect
          v-else
          v-model="selectedCategory"
          :options="categoryOptions"
          aria-label="笔记分类"
          placeholder="选择分类"
          compact
          class="category-picker"
        />
      </div>

      <div v-if="readOnly" class="editor-actions">
        <button
          type="button"
          class="btn btn-secondary btn-sm restore-btn"
          :disabled="!editorReady || restoring"
          @click="emit('restore', noteId)"
        >
          <RotateCcw :size="15" :stroke-width="1.75" aria-hidden="true" />
          恢复笔记
        </button>
      </div>
      <div v-else class="editor-actions">
        <span class="save-status" :class="`save-status-${saveStatus}`" :title="saveStatusText" aria-live="polite">
          <LoaderCircle v-if="saveStatus === 'saving'" :size="14" :stroke-width="1.75" class="status-spinner" aria-hidden="true" />
          <CheckCircle2 v-else-if="saveStatus === 'saved'" :size="14" :stroke-width="1.75" aria-hidden="true" />
          <AlertCircle v-else-if="saveStatus === 'error'" :size="14" :stroke-width="1.75" aria-hidden="true" />
          <span class="save-status-text tabular-nums">{{ saveStatusText }}</span>
        </span>
        <button class="btn btn-ghost btn-icon save-btn" @click="saveNote" title="保存笔记 (Ctrl+S)" aria-label="保存笔记">
          <Save :size="17" :stroke-width="1.75" aria-hidden="true" />
        </button>
      </div>
    </div>

    <!-- Milkdown Editor Area -->
    <div class="editor-body" v-if="editorReady">
      <MilkdownWrapper
        ref="editorRef"
        :default-value="initialContent"
        :read-only="readOnly"
        :on-change="handleContentChange"
        :image-upload="handleImageUpload"
        :file-upload="handleFileUpload"
      />
    </div>
    <div v-else class="loading-spinner">
      <div class="spinner"></div>
    </div>

    <!-- Desktop Micro Status Bar -->
    <footer v-if="editorReady" class="editor-statusbar desktop-only" aria-label="文档信息">
      <span class="statusbar-item tabular-nums">{{ noteStats.chars }} 字</span>
      <template v-if="noteStats.chars > 0">
        <span class="statusbar-dot" aria-hidden="true">·</span>
        <span class="statusbar-item tabular-nums">预计阅读 {{ noteStats.minutes }} 分钟</span>
      </template>
      <template v-if="noteStats.lines > 0">
        <span class="statusbar-dot" aria-hidden="true">·</span>
        <span class="statusbar-item tabular-nums">{{ noteStats.lines }} 行</span>
      </template>
      <span v-if="!readOnly" class="statusbar-shortcut">Ctrl + S 保存</span>
    </footer>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount, inject, computed, watch } from 'vue';
import { onBeforeRouteLeave, onBeforeRouteUpdate, useRoute, useRouter } from 'vue-router';
import { AlertCircle, ArrowLeft, CheckCircle2, LoaderCircle, RotateCcw, Save } from '@lucide/vue';
import { useNotesStore } from '@/stores/notes';
import MilkdownWrapper from '@/components/MilkdownWrapper.vue';
import CustomSelect from '@/components/CustomSelect.vue';
import type { SelectOption } from '@/types/ui';
import api from '@/api';

defineProps<{ restoring?: boolean }>();
const emit = defineEmits<{ restore: [id: string] }>();

const route = useRoute();
const router = useRouter();
const notesStore = useNotesStore();
const showToast = inject<(msg: string, type: string) => void>('showToast')!;

const initialContent = ref('');
const currentContent = ref('');
const selectedCategory = ref('');
const selectedTags = ref<string[]>([]);
const saving = ref(false);
const editorReady = ref(false);
const readOnly = ref(route.name === 'Trash' && !!route.query.noteId);
const contentChanged = ref(false);
const lastSavedContent = ref('');
const lastSavedCategory = ref('');
const lastSavedTags = ref<string[]>([]);
const lastSavedAt = ref<Date | null>(null);
const saveStatus = ref<'idle' | 'saving' | 'saved' | 'error'>('idle');
const editorRef = ref<{ getMarkdown: () => string } | null>(null);

let autoSaveTimer: ReturnType<typeof setTimeout> | undefined;
let activeSave: Promise<boolean> | null = null;
let flushPromise: Promise<boolean> | null = null;
let allowInternalNavigation = false;
let disposed = false;

const isEditing = computed(() => !!route.query.noteId);
const noteId = computed(() => route.query.noteId as string);
const isDirty = computed(() => !readOnly.value && editorReady.value && (
  (contentChanged.value && currentContent.value !== lastSavedContent.value)
  || selectedCategory.value !== lastSavedCategory.value
  || selectedTags.value.join(',') !== lastSavedTags.value.join(',')
));
const saveStatusText = computed(() => {
  if (!editorReady.value) return '加载中…';
  if (saveStatus.value === 'saving') return '保存中…';
  if (saveStatus.value === 'error') return '保存失败，请重试';
  if (saveStatus.value === 'saved' && lastSavedAt.value) {
    return `已保存 ${lastSavedAt.value.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}`;
  }
  return isDirty.value ? '未保存' : '已保存';
});

const categoryOptions = computed<SelectOption[]>(() =>
  notesStore.categories.map(category => ({
    value: category.id,
    prefix: category.isDefault ? '首页' : (category.notebookName || '未分配笔记本'),
    label: category.isDefault ? '默认' : category.name,
  })),
);

const noteStats = computed(() => {
  const raw = currentContent.value || '';
  const stripped = raw
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[`*_~>#-]/g, ' ')
    .trim();
  const cjkCount = (stripped.match(/[\u4e00-\u9fff]/g) || []).length;
  const nonCjkWords = stripped
    .replace(/[\u4e00-\u9fff]/g, ' ')
    .split(/\s+/)
    .filter(Boolean).length;
  const chars = cjkCount + nonCjkWords;
  const minutes = chars > 0 ? Math.max(1, Math.ceil(chars / 350)) : 0;
  const lines = raw.trim() ? raw.split('\n').filter(line => line.trim()).length : 0;
  return { chars, minutes, lines };
});

// Ctrl+S / Cmd+S 快捷键保存
function handleKeyDown(e: KeyboardEvent) {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
    e.preventDefault();
    void saveNote();
  }
}

async function goBack() {
  const newQuery = { ...route.query };
  delete newQuery.noteId;
  delete newQuery.newNote;
  await router.push({ path: route.path, query: newQuery });
}

function handleContentChange(markdown: string) {
  currentContent.value = markdown;
  contentChanged.value = true;
}

async function handleImageUpload(file: File): Promise<string> {
  const formData = new FormData();
  formData.append('files', file);

  try {
    const { data } = await api.post('/attachments', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });

    if (data && data.length > 0) {
      return data[0].url;
    }
    throw new Error('上传失败');
  } catch (e: any) {
    showToast(e.response?.data?.error || '图片上传失败', 'error');
    throw e;
  }
}

async function handleFileUpload(file: File): Promise<{ url: string; originalName: string; isImage: boolean }> {
  const formData = new FormData();
  formData.append('files', file);

  try {
    const { data } = await api.post('/attachments', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });

    if (data && data.length > 0) {
      return {
        url: data[0].url,
        originalName: data[0].originalName,
        isImage: data[0].isImage,
      };
    }
    throw new Error('上传失败');
  } catch (e: any) {
    showToast(e.response?.data?.error || '文件上传失败', 'error');
    throw e;
  }
}

function clearAutoSaveTimer() {
  if (autoSaveTimer) {
    clearTimeout(autoSaveTimer);
    autoSaveTimer = undefined;
  }
}

function syncEditorContent() {
  if (editorRef.value) currentContent.value = editorRef.value.getMarkdown();
}

function scheduleAutoSave() {
  clearAutoSaveTimer();
  if (!editorReady.value || !isDirty.value) return;
  autoSaveTimer = setTimeout(() => {
    autoSaveTimer = undefined;
    void flushSave();
  }, 5000);
}

async function refreshCurrentList() {
  if (route.name === 'Notebook') {
    await notesStore.fetchNotes({ notebookId: route.params.id as string }, { silent: true });
  } else if (route.name === 'Category') {
    await notesStore.fetchNotes({ categoryId: route.params.id as string }, { silent: true });
  } else if (route.name === 'Tag') {
    await notesStore.fetchNotes({ tagId: route.params.id as string }, { silent: true });
  } else if (route.name === 'Search') {
    await notesStore.fetchNotes({ search: route.query.q as string }, { silent: true });
  } else {
    await notesStore.fetchNotes(undefined, { silent: true });
  }
}

async function persistSnapshot(): Promise<boolean> {
  const content = currentContent.value;
  const categoryId = selectedCategory.value;

  if (!isEditing.value && !content.trim()) {
    lastSavedCategory.value = categoryId;
    saveStatus.value = 'saved';
    return true;
  }

  saving.value = true;
  saveStatus.value = 'saving';
  try {
    // Auto-parse tags from content (matches #tagName or \#tagName, avoiding # heading space)
    const tagRegex = /(?:^|\s)\\?#([a-zA-Z0-9_\u4e00-\u9fa5]+)/g;
    const matches = [...content.matchAll(tagRegex)];
    const tagNames = [...new Set(matches.map(m => m[1]))];

    selectedTags.value = [];
    for (const name of tagNames) {
      let tag = notesStore.tags.find(t => t.name.toLowerCase() === name.toLowerCase());
      if (!tag) {
        tag = await notesStore.createTag(name);
      }
      selectedTags.value.push(tag.id);
    }

    if (isEditing.value) {
      await notesStore.updateNote(noteId.value, {
        content,
        categoryId,
        tagIds: selectedTags.value,
      });
    } else {
      const id = await notesStore.createNote(content, categoryId, selectedTags.value);
      allowInternalNavigation = true;
      try {
        await router.replace({ path: route.path, query: { ...route.query, noteId: id, newNote: undefined } });
      } finally {
        allowInternalNavigation = false;
      }
    }

    lastSavedContent.value = content;
    lastSavedCategory.value = categoryId;
    lastSavedTags.value = [...selectedTags.value];
    lastSavedAt.value = new Date();
    saveStatus.value = isDirty.value ? 'idle' : 'saved';

    await notesStore.fetchTags();
    await refreshCurrentList();
    return true;
  } catch {
    saveStatus.value = 'error';
    return false;
  } finally {
    saving.value = false;
  }
}

async function flushSave(showErrorFeedback = false): Promise<boolean> {
  if (readOnly.value) return true;
  syncEditorContent();
  clearAutoSaveTimer();

  if (!flushPromise) {
    flushPromise = (async () => {
      while (isDirty.value) {
        activeSave = persistSnapshot();
        const succeeded = await activeSave;
        activeSave = null;
        if (!succeeded) return false;
      }
      return true;
    })().finally(() => {
      flushPromise = null;
    });
  }

  const succeeded = await flushPromise;
  if (showErrorFeedback && !succeeded) {
    showToast('保存失败，已保留当前内容', 'error');
  }
  return succeeded;
}

async function saveNote() {
  if (!editorReady.value || readOnly.value) return;
  await flushSave(true);
}

async function guardNavigation() {
  if (allowInternalNavigation) return true;
  if (!isDirty.value && !activeSave && !flushPromise) return true;
  return flushSave(true);
}

function handleBeforeUnload(event: BeforeUnloadEvent) {
  if (readOnly.value) return;
  syncEditorContent();
  if (!isDirty.value && !activeSave && !flushPromise) return;
  event.preventDefault();
  event.returnValue = '';
}

onBeforeRouteUpdate(guardNavigation);
onBeforeRouteLeave(guardNavigation);

watch([currentContent, selectedCategory], () => {
  if (!editorReady.value) return;
  if (isDirty.value) {
    if (saveStatus.value !== 'error') saveStatus.value = 'idle';
    scheduleAutoSave();
  } else {
    clearAutoSaveTimer();
    saveStatus.value = 'saved';
  }
});

onMounted(async () => {
  window.addEventListener('keydown', handleKeyDown);
  window.addEventListener('beforeunload', handleBeforeUnload);

  await notesStore.fetchCategories();
  await notesStore.fetchTags();
  if (disposed) return;

  // Set default category: 如果当前在某个分类页面，新建笔记默认使用该分类
  if (!isEditing.value && route.name === 'Category' && route.params.id) {
    selectedCategory.value = route.params.id as string;
  } else if (!isEditing.value && route.name === 'Notebook' && route.params.id) {
    const firstCategory = notesStore.categories
      .filter(category => category.notebookId === route.params.id)
      .sort((a, b) => a.sortOrder - b.sortOrder)[0];
    if (!firstCategory) {
      showToast('请先为该笔记本创建分类', 'error');
      await goBack();
      return;
    }
    selectedCategory.value = firstCategory.id;
  } else {
    const defaultCat = notesStore.categories.find(c => c.isDefault);
    if (defaultCat) selectedCategory.value = defaultCat.id;
  }

  // If editing, load note
  if (isEditing.value) {
    try {
      const note = await notesStore.getNote(noteId.value);
      if (disposed) return;
      readOnly.value = note.isDeleted;
      initialContent.value = note.content;
      currentContent.value = note.content;
      selectedCategory.value = note.categoryId;
      selectedTags.value = note.tags.map(t => t.id);
    } catch {
      if (disposed) return;
      showToast('加载笔记失败', 'error');
      await goBack();
      return;
    }
  }

  lastSavedContent.value = currentContent.value;
  lastSavedCategory.value = selectedCategory.value;
  lastSavedTags.value = [...selectedTags.value];
  lastSavedAt.value = null;
  saveStatus.value = 'saved';
  editorReady.value = true;
});

onBeforeUnmount(() => {
  disposed = true;
  clearAutoSaveTimer();
  window.removeEventListener('keydown', handleKeyDown);
  window.removeEventListener('beforeunload', handleBeforeUnload);
});

defineExpose({ flushSave });
</script>

<style scoped>
.editor-view {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  background: var(--color-bg-secondary);
}

.editor-header {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 46px;
  padding: 6px 16px;
  border-bottom: 1px solid var(--color-border-light);
  background: var(--color-bg-secondary);
  flex-shrink: 0;
}

.editor-meta {
  display: flex;
  align-items: center;
  min-width: 0;
  flex-shrink: 1;
}

.category-picker {
  max-width: 240px;
}

.editor-actions {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.save-status {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 8px;
  border-radius: var(--radius-full);
  color: var(--color-text-muted);
  font-size: var(--font-size-xs);
  white-space: nowrap;
}

.save-status-error {
  color: var(--color-danger);
  background: var(--color-danger-subtle);
}

.save-status-saved {
  color: var(--color-success);
}

.status-spinner {
  animation: spin 0.8s linear infinite;
}

.save-btn {
  width: 32px;
  height: 32px;
}

.editor-body {
  flex: 1;
  min-height: 0;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.editor-view .loading-spinner {
  flex: 1;
}

.editor-statusbar {
  height: 30px;
  min-height: 30px;
  padding: 0 16px;
  border-top: 1px solid var(--color-border-light);
  background: var(--color-bg-secondary);
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 11px;
  color: var(--color-text-muted);
  flex-shrink: 0;
}

.statusbar-dot {
  opacity: 0.45;
}

.statusbar-shortcut {
  margin-left: auto;
  font-family: var(--font-mono);
  font-size: 11px;
  opacity: 0.75;
}

@media (min-width: 769px) {
  .back-btn {
    display: none;
  }
}

@media (max-width: 768px) {
  .editor-view {
    height: 100%;
    background: var(--color-bg-secondary);
  }

  .editor-header {
    flex-wrap: nowrap;
    gap: 6px;
    height: var(--topbar-height);
    min-height: var(--topbar-height);
    padding: 0 10px;
  }

  .editor-meta {
    flex: 1;
    min-width: 0;
  }

  .category-picker {
    width: 100%;
    max-width: none;
  }

  .editor-actions {
    flex: none;
    max-width: 55%;
    gap: 4px;
  }

  .back-btn,
  .editor-actions > .btn {
    width: 44px;
    min-height: 44px;
    flex-shrink: 0;
    padding: 0;
  }

  .editor-actions > .restore-btn {
    width: auto;
    padding-inline: 10px;
  }

  .save-status,
  .save-status-text {
    min-width: 0;
  }

  .save-status > svg {
    flex: none;
  }

  .save-status-text {
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .editor-statusbar {
    display: none;
  }
}
</style>
