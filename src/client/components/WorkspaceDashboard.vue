<template>
  <div class="dashboard-scroll">
    <div class="dashboard-container">
      <!-- Greeting & Quick Actions -->
      <header class="dashboard-hero">
        <div class="dashboard-greeting-block">
          <div class="dashboard-date">
            <span class="dashboard-date-dot" aria-hidden="true"></span>
            <span class="tabular-nums">{{ formattedDate }}</span>
          </div>
          <h2 class="dashboard-greeting">{{ greetingText }}</h2>
        </div>

        <div class="dashboard-actions">
          <router-link :to="newNoteTarget" class="btn btn-primary dashboard-action-btn">
            <Plus :size="15" :stroke-width="2" aria-hidden="true" />
            新建笔记
          </router-link>
          <router-link to="/categories" class="btn btn-secondary dashboard-action-btn">
            <FolderCog :size="15" :stroke-width="1.75" aria-hidden="true" />
            管理分类
          </router-link>
        </div>
      </header>

      <!-- Pinned Notes -->
      <section v-if="pinnedNotes.length > 0" class="dashboard-section">
        <div class="dashboard-section-header">
          <h3 class="dashboard-section-title">
            <Pin :size="15" :stroke-width="1.75" aria-hidden="true" />
            置顶笔记
          </h3>
          <span class="dashboard-section-meta tabular-nums">{{ pinnedNotes.length }} 篇</span>
        </div>

        <div class="pinned-grid">
          <button
            v-for="note in pinnedNotes.slice(0, 4)"
            :key="note.id"
            type="button"
            class="pinned-card"
            @click="emit('openNote', note)"
          >
            <div class="pinned-card-top">
              <span class="pinned-card-title">{{ note.title }}</span>
              <span class="pinned-card-date tabular-nums">{{ formatShortDate(note.updatedAt) }}</span>
            </div>
            <p class="pinned-card-preview">{{ note.preview || '空笔记' }}</p>
            <div class="pinned-card-footer">
              <span class="pinned-card-category">{{ note.categoryName }}</span>
            </div>
          </button>
        </div>
      </section>

      <!-- Recent Edits -->
      <section class="dashboard-section">
        <div class="dashboard-section-header">
          <h3 class="dashboard-section-title">
            <Clock :size="15" :stroke-width="1.75" aria-hidden="true" />
            最近编辑
          </h3>
          <span class="dashboard-section-meta tabular-nums">{{ scopeLabel }} · 共 {{ notes.length }} 篇</span>
        </div>

        <div v-if="recentNotes.length > 0" class="recent-list">
          <button
            v-for="note in recentNotes"
            :key="note.id"
            type="button"
            class="recent-row"
            @click="emit('openNote', note)"
          >
            <FileText class="recent-row-icon" :size="15" :stroke-width="1.75" aria-hidden="true" />
            <span class="recent-row-title">{{ note.title }}</span>
            <span class="recent-row-category">{{ note.categoryName }}</span>
            <span class="recent-row-time tabular-nums">{{ formatRelativeTime(note.updatedAt) }}</span>
          </button>
        </div>

        <div v-else class="dashboard-empty-card">
          <p class="dashboard-empty-text">当前视图还没有笔记，点击上方「新建笔记」开始记录。</p>
        </div>
      </section>

      <!-- Quick Entry Grid (Notebooks & Tags) -->
      <section v-if="notebookEntries.length > 0 || activeTags.length > 0" class="dashboard-section">
        <div class="dashboard-section-header">
          <h3 class="dashboard-section-title">
            <LayoutGrid :size="15" :stroke-width="1.75" aria-hidden="true" />
            常用入口
          </h3>
          <router-link to="/categories" class="dashboard-section-link">
            全部分类
            <ChevronRight :size="14" :stroke-width="1.75" aria-hidden="true" />
          </router-link>
        </div>

        <div class="entry-grid">
          <div v-for="entry in notebookEntries" :key="entry.notebook.id" class="entry-card">
            <router-link :to="`/notebook/${entry.notebook.id}`" class="entry-card-title">
              <Folder :size="14" :stroke-width="1.75" aria-hidden="true" />
              <span>{{ entry.notebook.name }}</span>
            </router-link>
            <div v-if="entry.categories.length > 0" class="entry-links">
              <router-link
                v-for="cat in entry.categories.slice(0, 6)"
                :key="cat.id"
                :to="`/category/${cat.id}`"
                class="entry-link"
              >
                <span class="entry-link-name">{{ cat.name }}</span>
                <span v-if="cat.noteCount > 0" class="entry-link-count tabular-nums">{{ cat.noteCount }}</span>
              </router-link>
            </div>
            <div v-else class="entry-empty">暂无分类</div>
          </div>

          <div v-if="activeTags.length > 0" class="entry-card">
            <router-link to="/tags" class="entry-card-title">
              <Tags :size="14" :stroke-width="1.75" aria-hidden="true" />
              <span>常用标签</span>
            </router-link>
            <div class="entry-links">
              <router-link
                v-for="tag in activeTags.slice(0, 6)"
                :key="tag.id"
                :to="`/tag/${tag.id}`"
                class="entry-link"
              >
                <span class="entry-link-name">#{{ tag.name }}</span>
                <span class="entry-link-count tabular-nums">{{ tag.noteCount }}</span>
              </router-link>
            </div>
          </div>
        </div>
      </section>

      <footer class="dashboard-footer">
        编辑时按 <kbd>Ctrl</kbd> + <kbd>S</kbd> 可立即保存
      </footer>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import type { RouteLocationRaw } from 'vue-router';
import {
  ChevronRight,
  Clock,
  FileText,
  Folder,
  FolderCog,
  LayoutGrid,
  Pin,
  Plus,
  Tags,
} from '@lucide/vue';
import { useAuthStore } from '@/stores/auth';
import { useNotesStore, type NoteListItem } from '@/stores/notes';

const props = defineProps<{
  notes: NoteListItem[];
  scopeLabel: string;
  newNoteTarget: RouteLocationRaw;
}>();

const emit = defineEmits<{
  openNote: [note: NoteListItem];
}>();

const authStore = useAuthStore();
const notesStore = useNotesStore();

const weekdays = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];

const formattedDate = computed(() => {
  const now = new Date();
  return `${now.getMonth() + 1}月${now.getDate()}日 ${weekdays[now.getDay()]}`;
});

const greetingText = computed(() => {
  const hour = new Date().getHours();
  let period = '晚上好';
  if (hour < 6) period = '凌晨好';
  else if (hour < 12) period = '上午好';
  else if (hour < 14) period = '中午好';
  else if (hour < 18) period = '下午好';
  const name = authStore.user?.displayName || authStore.user?.username || '';
  return name ? `${period}，${name}` : period;
});

function parseUtcDate(dateStr: string): Date {
  const normalized = dateStr.includes('T')
    ? dateStr
    : `${dateStr.replace(' ', 'T')}Z`;
  return new Date(normalized);
}

function formatShortDate(dateStr: string): string {
  const d = parseUtcDate(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr.slice(0, 10);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}/${month}/${day}`;
}

function formatRelativeTime(dateStr: string): string {
  const d = parseUtcDate(dateStr);
  if (Number.isNaN(d.getTime())) return '';
  const diff = Date.now() - d.getTime();
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);
  if (minutes < 1) return '刚刚';
  if (minutes < 60) return `${minutes} 分钟前`;
  if (hours < 24) return `${hours} 小时前`;
  if (days < 7) return `${days} 天前`;
  return formatShortDate(dateStr);
}

const pinnedNotes = computed(() => props.notes.filter(note => note.isPinned));

const recentNotes = computed(() =>
  [...props.notes]
    .sort((a, b) => parseUtcDate(b.updatedAt).getTime() - parseUtcDate(a.updatedAt).getTime())
    .slice(0, 6),
);

const notebookEntries = computed(() =>
  notesStore.notebooks.map(notebook => ({
    notebook,
    categories: notesStore.categories.filter(cat => cat.notebookId === notebook.id),
  })),
);

const activeTags = computed(() =>
  notesStore.tags
    .filter(tag => tag.noteCount > 0)
    .sort((a, b) => b.noteCount - a.noteCount),
);
</script>

<style scoped>
.dashboard-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  background: var(--color-bg-secondary);
}

.dashboard-container {
  max-width: 860px;
  margin: 0 auto;
  padding: 36px 36px 44px;
  display: flex;
  flex-direction: column;
  gap: 28px;
}

/* Hero */
.dashboard-hero {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 16px;
}

.dashboard-greeting-block {
  min-width: 0;
}

.dashboard-date {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: var(--font-size-xs);
  color: var(--color-text-muted);
  margin-bottom: 6px;
}

.dashboard-date-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--color-success);
  flex-shrink: 0;
}

.dashboard-greeting {
  font-size: 1.625rem;
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1.25;
  color: var(--color-text-primary);
}

.dashboard-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.dashboard-action-btn {
  height: 36px;
  padding: 0 14px;
  font-size: var(--font-size-xs);
}

/* Sections */
.dashboard-section {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.dashboard-section-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.dashboard-section-title {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: var(--font-size-sm);
  font-weight: 600;
  color: var(--color-text-primary);
}

.dashboard-section-title svg {
  color: var(--color-text-secondary);
}

.dashboard-section-meta {
  font-size: var(--font-size-xs);
  color: var(--color-text-muted);
}

.dashboard-section-link {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  font-size: var(--font-size-xs);
  color: var(--color-text-muted);
  transition: color var(--transition-fast);
}

.dashboard-section-link:hover {
  color: var(--color-text-primary);
}

/* Pinned Cards */
.pinned-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 12px;
}

.pinned-card {
  display: flex;
  flex-direction: column;
  text-align: left;
  padding: 14px 16px;
  border: 1px solid var(--color-border-light);
  border-radius: var(--radius-md);
  background: var(--color-bg-card);
  color: inherit;
  font-family: var(--font-family);
  cursor: pointer;
  transition: border-color var(--transition-fast), background-color var(--transition-fast);
}

.pinned-card:hover {
  border-color: var(--color-border);
  background: var(--color-surface-subtle);
}

.pinned-card-top {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 6px;
}

.pinned-card-title {
  font-size: var(--font-size-sm);
  font-weight: 600;
  color: var(--color-text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  min-width: 0;
}

.pinned-card-date {
  font-size: 11px;
  color: var(--color-text-muted);
  flex-shrink: 0;
}

.pinned-card-preview {
  font-size: var(--font-size-xs);
  color: var(--color-text-secondary);
  line-height: 1.55;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  margin-bottom: 10px;
}

.pinned-card-footer {
  margin-top: auto;
  display: flex;
  align-items: center;
}

.pinned-card-category {
  font-size: 11px;
  color: var(--color-text-muted);
}

/* Recent Divider List */
.recent-list {
  display: flex;
  flex-direction: column;
  border-top: 1px solid var(--color-border-light);
}

.recent-row {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 11px 8px;
  border: 0;
  border-bottom: 1px solid var(--color-border-light);
  border-radius: 0;
  background: transparent;
  color: inherit;
  font-family: var(--font-family);
  text-align: left;
  cursor: pointer;
  transition: background-color var(--transition-fast);
}

.recent-row:hover {
  background: var(--color-bg-hover);
}

.recent-row-icon {
  color: var(--color-text-muted);
  flex-shrink: 0;
}

.recent-row-title {
  flex: 1;
  min-width: 0;
  font-size: var(--font-size-sm);
  font-weight: 500;
  color: var(--color-text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.recent-row-category {
  font-size: 11px;
  color: var(--color-text-muted);
  padding: 1px 7px;
  border-radius: var(--radius-full);
  background: var(--color-surface-subtle);
  max-width: 120px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  flex-shrink: 0;
}

.recent-row-time {
  font-size: var(--font-size-xs);
  color: var(--color-text-muted);
  flex-shrink: 0;
  min-width: 64px;
  text-align: right;
}

.dashboard-empty-card {
  padding: 20px;
  border-radius: var(--radius-md);
  background: var(--color-surface-subtle);
  border: 1px solid var(--color-border-light);
  text-align: center;
}

.dashboard-empty-text {
  font-size: var(--font-size-xs);
  color: var(--color-text-muted);
}

/* Quick Entry Modular Blocks */
.entry-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(185px, 1fr));
  gap: 12px;
}

.entry-card {
  padding: 14px 16px;
  border-radius: var(--radius-md);
  background: var(--color-surface-subtle);
  border: 1px solid var(--color-border-light);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.entry-card-title {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: var(--font-size-xs);
  font-weight: 600;
  color: var(--color-text-primary);
  transition: opacity var(--transition-fast);
}

.entry-card-title svg {
  color: var(--color-text-secondary);
  flex-shrink: 0;
}

.entry-card-title span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.entry-card-title:hover {
  opacity: 0.72;
}

.entry-links {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px 10px;
}

.entry-link {
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
  font-size: var(--font-size-xs);
  color: var(--color-text-secondary);
  min-width: 0;
  transition: color var(--transition-fast);
}

.entry-link:hover {
  color: var(--color-text-primary);
}

.entry-link-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.entry-link-count {
  font-size: 11px;
  color: var(--color-text-muted);
  flex-shrink: 0;
}

.entry-empty {
  font-size: var(--font-size-xs);
  color: var(--color-text-muted);
}

/* Footer Hint */
.dashboard-footer {
  padding-top: 4px;
  font-size: var(--font-size-xs);
  color: var(--color-text-muted);
}

.dashboard-footer kbd {
  display: inline-block;
  padding: 1px 6px;
  margin: 0 2px;
  border-radius: 5px;
  border: 1px solid var(--color-border);
  background: var(--color-surface-subtle);
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--color-text-secondary);
}

/* Minimal style: borderless soft gray blocks + crisp typographic contrast */
:global([data-style="minimal"]) .dashboard-section-title,
:global([data-style="minimal"]) .pinned-card-title {
  font-weight: 650;
  letter-spacing: -0.015em;
}

:global([data-style="minimal"]) .pinned-card,
:global([data-style="minimal"]) .entry-card,
:global([data-style="minimal"]) .dashboard-empty-card {
  border-color: transparent;
  border-radius: 12px;
}

:global([data-style="minimal"]) .pinned-card:hover {
  border-color: transparent;
  background: var(--color-bg-hover);
}

:global([data-style="minimal"]) .recent-row-title {
  font-weight: 600;
}

:global([data-style="minimal"]) .recent-row:hover {
  background: var(--color-surface-subtle);
}

:global([data-style="minimal"]) .recent-row-category {
  background: rgba(17, 17, 20, 0.05);
}

:global([data-style="minimal"][data-theme="dark"]) .recent-row-category {
  background: rgba(255, 255, 255, 0.07);
}
</style>
