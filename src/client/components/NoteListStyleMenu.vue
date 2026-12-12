<template>
  <details ref="dropdown" class="list-style-menu" @keydown.esc="dismissWithKeyboard" @focusout="closeOnFocusOut">
    <summary ref="trigger" class="btn btn-ghost btn-icon list-style-trigger" aria-label="列表样式" title="列表样式">
      <component :is="settings.noteListStyle === 'cards' ? LayoutList : List" :size="18" :stroke-width="1.75" aria-hidden="true" />
    </summary>
    <div class="list-style-options">
      <button
        v-for="option in options"
        :key="option.value"
        type="button"
        class="btn btn-ghost list-style-option"
        :aria-pressed="settings.noteListStyle === option.value"
        @click="selectStyle(option.value)"
      >
        <component :is="option.icon" :size="16" :stroke-width="1.75" aria-hidden="true" />
        {{ option.label }}
        <Check v-if="settings.noteListStyle === option.value" class="list-style-check" :size="15" :stroke-width="2" aria-hidden="true" />
      </button>
    </div>
  </details>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { Check, LayoutList, List } from '@lucide/vue';
import { useSettingsStore, type NoteListStyle } from '@/stores/settings';

const settings = useSettingsStore();
const dropdown = ref<HTMLDetailsElement | null>(null);
const trigger = ref<HTMLElement | null>(null);
const options = [
  { value: 'cards', label: '圆角卡片', icon: LayoutList },
  { value: 'flat', label: '分隔线列表', icon: List },
] as const;

function close(restoreFocus = false) {
  if (!dropdown.value?.open) return;
  dropdown.value.open = false;
  if (restoreFocus) trigger.value?.focus();
}

function selectStyle(style: NoteListStyle) {
  settings.setNoteListStyle(style);
  close(true);
}

function dismissWithKeyboard(event: KeyboardEvent) {
  if (!dropdown.value?.open) return;
  event.stopPropagation();
  close(true);
}

function closeOnFocusOut(event: FocusEvent) {
  if (!dropdown.value?.contains(event.relatedTarget as Node | null)) close();
}

function closeOnOutsideClick(event: PointerEvent) {
  if (!dropdown.value?.contains(event.target as Node)) close();
}

onMounted(() => document.addEventListener('pointerdown', closeOnOutsideClick));
onBeforeUnmount(() => document.removeEventListener('pointerdown', closeOnOutsideClick));
</script>

<style scoped>
.list-style-menu {
  position: relative;
  flex: none;
}

.list-style-trigger {
  width: 36px;
  height: 36px;
  list-style: none;
}

.list-style-trigger::-webkit-details-marker {
  display: none;
}

.list-style-menu[open] {
  z-index: 30;
}

.list-style-menu[open] .list-style-trigger {
  background: var(--color-accent-light);
  color: var(--color-accent);
}

.list-style-options {
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  min-width: 10rem;
  display: grid;
  gap: 2px;
  padding: 4px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-bg-secondary);
  box-shadow: 0 12px 32px var(--color-shadow-lg);
}

.list-style-option {
  justify-content: flex-start;
  min-height: 36px;
  padding: 6px 10px;
  border-radius: 6px;
  font-size: var(--font-size-sm);
}

.list-style-option[aria-pressed="true"] {
  background: var(--color-accent-light);
  color: var(--color-accent);
}

.list-style-check {
  margin-left: auto;
}

@media (max-width: 768px) {
  .list-style-trigger {
    width: 44px;
    height: 44px;
  }

  .list-style-option {
    min-height: 44px;
  }
}
</style>
