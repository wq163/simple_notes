<template>
  <div class="manage-view manage-container">
    <div class="page-header">
      <div>
        <h1 class="page-title">标签管理</h1>
        <p class="page-subtitle">在正文中输入 #标签名 会自动创建并关联标签</p>
      </div>
      <button class="btn btn-primary btn-sm" @click="showAddModal = true">
        <Plus :size="15" :stroke-width="2" aria-hidden="true" />
        新建标签
      </button>
    </div>

    <div v-if="notesStore.tags.length === 0" class="empty-state card">
      <div class="empty-state-icon-wrap" aria-hidden="true">
        <Tags :size="24" :stroke-width="1.5" />
      </div>
      <p class="empty-state-text">还没有标签</p>
      <button class="btn btn-primary btn-sm" @click="showAddModal = true">
        <Plus :size="15" :stroke-width="2" aria-hidden="true" />
        创建第一个标签
      </button>
    </div>

    <div v-else class="tags-grid">
      <div v-for="tag in notesStore.tags" :key="tag.id" class="tag-card card">
        <div class="tag-card-main">
          <div class="tag-name-row">
            <span class="tag-hash">#</span>
            <span class="item-name">{{ tag.name }}</span>
          </div>
          <span class="item-count tabular-nums">{{ tag.noteCount }} 篇笔记</span>
        </div>
        <div class="item-actions">
          <button class="btn btn-ghost btn-icon btn-sm" @click="startEdit(tag)" title="编辑标签" aria-label="编辑标签">
            <Pencil :size="15" :stroke-width="1.75" aria-hidden="true" />
          </button>
          <button class="btn btn-danger-ghost btn-icon btn-sm" @click="deleteItem(tag)" title="删除标签" aria-label="删除标签">
            <Trash2 :size="15" :stroke-width="1.75" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>

    <!-- Add/Edit Modal -->
    <div v-if="showAddModal || editingItem" class="modal-overlay" @click.self="closeModal">
      <div ref="dialogRef" class="modal-content" role="dialog" aria-modal="true" aria-labelledby="tag-dialog-title" tabindex="-1">
        <div class="modal-header">
          <h2 id="tag-dialog-title" class="modal-title">{{ editingItem ? '编辑标签' : '新建标签' }}</h2>
          <button class="btn btn-ghost btn-icon" @click="closeModal" aria-label="关闭">
            <X :size="18" :stroke-width="1.75" aria-hidden="true" />
          </button>
        </div>
        <div class="form-group">
          <label class="form-label" for="tag-name">标签名称</label>
          <input id="tag-name" v-model="itemName" class="form-input" placeholder="输入标签名称" @keydown.enter="submitItem" data-autofocus />
        </div>
        <div class="modal-footer">
          <button class="btn btn-secondary" @click="closeModal">取消</button>
          <button class="btn btn-primary" @click="submitItem" :disabled="!itemName.trim()">确定</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, inject, onMounted } from 'vue';
import { Pencil, Plus, Tags, Trash2, X } from '@lucide/vue';
import { useNotesStore, type Tag } from '@/stores/notes';
import { useModalFocus } from '@/composables/useModalFocus';
import type { ConfirmFn } from '@/composables/useConfirm';

const notesStore = useNotesStore();
const showToast = inject<(msg: string, type: string) => void>('showToast')!;
const confirmAction = inject<ConfirmFn>('confirmAction')!;

const showAddModal = ref(false);
const editingItem = ref<Tag | null>(null);
const itemName = ref('');
const modalOpen = computed(() => showAddModal.value || !!editingItem.value);

function startEdit(tag: Tag) {
  editingItem.value = tag;
  itemName.value = tag.name;
}

function closeModal() {
  showAddModal.value = false;
  editingItem.value = null;
  itemName.value = '';
}

const { dialogRef } = useModalFocus(modalOpen, closeModal);

async function submitItem() {
  if (!itemName.value.trim()) return;

  try {
    if (editingItem.value) {
      await notesStore.updateTag(editingItem.value.id, itemName.value.trim());
      showToast('标签已更新', 'success');
    } else {
      await notesStore.createTag(itemName.value.trim());
      showToast('标签已创建', 'success');
    }
    closeModal();
    await notesStore.fetchTags();
  } catch (e: any) {
    showToast(e.response?.data?.error || '操作失败', 'error');
  }
}

async function deleteItem(tag: Tag) {
  const confirmed = await confirmAction({
    title: '删除标签',
    message: `确定删除标签“#${tag.name}”？已关联的笔记内容不会受影响。`,
    confirmText: '删除',
    danger: true,
  });
  if (!confirmed) return;

  try {
    await notesStore.deleteTag(tag.id);
    showToast('标签已删除', 'success');
  } catch (e: any) {
    showToast(e.response?.data?.error || '删除失败', 'error');
  }
}

onMounted(() => notesStore.fetchTags());
</script>

<style scoped>
.tags-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 10px;
}

.tag-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 13px 14px;
  transition: border-color var(--transition-fast), background-color var(--transition-fast);
}

.tag-card:hover {
  border-color: var(--color-border);
}

.tag-card-main {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.tag-name-row {
  display: flex;
  align-items: baseline;
  gap: 3px;
  min-width: 0;
}

.tag-hash {
  color: var(--color-accent);
  font-weight: 600;
  font-size: var(--font-size-sm);
}

.item-name {
  font-weight: 500;
  font-size: var(--font-size-sm);
  color: var(--color-text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.item-count {
  font-size: var(--font-size-xs);
  color: var(--color-text-muted);
}

.item-actions {
  display: flex;
  align-items: center;
  gap: 2px;
  flex-shrink: 0;
}

.item-actions .btn-icon {
  width: 30px;
  height: 30px;
}

@media (max-width: 768px) {
  .tags-grid {
    grid-template-columns: 1fr;
  }

  .item-actions .btn-icon {
    width: 44px;
    height: 44px;
  }
}
</style>
