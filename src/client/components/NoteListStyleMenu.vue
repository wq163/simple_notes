<template>
  <details ref="dropdown" class="display-menu" @keydown.esc="dismissWithKeyboard" @focusout="closeOnFocusOut">
    <summary ref="trigger" class="btn btn-ghost btn-icon display-menu-trigger" aria-label="显示选项" title="显示选项">
      <SlidersHorizontal :size="19" :stroke-width="1.75" aria-hidden="true" />
    </summary>

    <div class="display-panel" role="group" aria-label="显示与外观选项">
      <!-- List Style (workspace only) -->
      <div v-if="showListStyle" class="panel-group">
        <div class="panel-label">列表样式</div>
        <div class="panel-segmented">
          <button
            type="button"
            class="panel-seg-btn"
            :class="{ active: settings.noteListStyle === 'cards' }"
            :aria-pressed="settings.noteListStyle === 'cards'"
            @click="settings.setNoteListStyle('cards')"
          >
            <LayoutList :size="14" :stroke-width="1.75" aria-hidden="true" />
            卡片
          </button>
          <button
            type="button"
            class="panel-seg-btn"
            :class="{ active: settings.noteListStyle === 'flat' }"
            :aria-pressed="settings.noteListStyle === 'flat'"
            @click="settings.setNoteListStyle('flat')"
          >
            <List :size="14" :stroke-width="1.75" aria-hidden="true" />
            分隔线
          </button>
        </div>
      </div>

      <!-- UI Style -->
      <div class="panel-group">
        <div class="panel-label">界面风格</div>
        <div class="panel-segmented">
          <button
            type="button"
            class="panel-seg-btn"
            :class="{ active: settings.uiStyle === 'minimal' }"
            :aria-pressed="settings.uiStyle === 'minimal'"
            @click="settings.setUiStyle('minimal')"
          >
            <span class="style-swatch swatch-minimal" aria-hidden="true"></span>
            极简
          </button>
          <button
            type="button"
            class="panel-seg-btn"
            :class="{ active: settings.uiStyle === 'classic' }"
            :aria-pressed="settings.uiStyle === 'classic'"
            @click="settings.setUiStyle('classic')"
          >
            <span class="style-swatch swatch-classic" aria-hidden="true"></span>
            经典
          </button>
        </div>
      </div>

      <!-- Light / Dark Mode -->
      <div class="panel-group">
        <div class="panel-label">主题模式</div>
        <div class="panel-segmented">
          <button
            type="button"
            class="panel-seg-btn"
            :class="{ active: settings.theme === 'light' }"
            :aria-pressed="settings.theme === 'light'"
            :disabled="updatingTheme"
            @click="selectTheme('light')"
          >
            <Sun :size="14" :stroke-width="1.75" aria-hidden="true" />
            浅色
          </button>
          <button
            type="button"
            class="panel-seg-btn"
            :class="{ active: settings.theme === 'dark' }"
            :aria-pressed="settings.theme === 'dark'"
            :disabled="updatingTheme"
            @click="selectTheme('dark')"
          >
            <Moon :size="14" :stroke-width="1.75" aria-hidden="true" />
            深色
          </button>
        </div>
      </div>
    </div>
  </details>
</template>

<script setup lang="ts">
import { inject, onBeforeUnmount, onMounted, ref } from 'vue';
import { LayoutList, List, Moon, SlidersHorizontal, Sun } from '@lucide/vue';
import { useSettingsStore } from '@/stores/settings';

withDefaults(defineProps<{
  showListStyle?: boolean;
}>(), {
  showListStyle: true,
});

const settings = useSettingsStore();
const showToast = inject<((msg: string, type: string) => void) | undefined>('showToast', undefined);
const dropdown = ref<HTMLDetailsElement | null>(null);
const trigger = ref<HTMLElement | null>(null);
const updatingTheme = ref(false);

function close(restoreFocus = false) {
  if (!dropdown.value?.open) return;
  dropdown.value.open = false;
  if (restoreFocus) trigger.value?.focus();
}

async function selectTheme(theme: 'light' | 'dark') {
  if (settings.theme === theme || updatingTheme.value) return;
  updatingTheme.value = true;
  try {
    await settings.updateSettings({ theme });
  } catch {
    showToast?.('主题保存失败', 'error');
  } finally {
    updatingTheme.value = false;
  }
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
.display-menu {
  position: relative;
  flex: none;
}

.display-menu-trigger {
  width: 36px;
  height: 36px;
  list-style: none;
}

.display-menu-trigger::-webkit-details-marker {
  display: none;
}

.display-menu[open] {
  z-index: 40;
}

.display-menu[open] .display-menu-trigger {
  background: var(--color-accent-light);
  color: var(--color-accent);
}

.display-panel {
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  width: 228px;
  max-width: calc(100vw - 20px);
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 12px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-bg-secondary);
  box-shadow: 0 12px 32px var(--color-shadow-lg);
  animation: fadeIn 0.12s ease;
}

.panel-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.panel-label {
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.04em;
  color: var(--color-text-muted);
  padding-left: 2px;
}

.panel-segmented {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 2px;
  padding: 3px;
  border-radius: var(--radius-sm);
  background: var(--color-bg-input);
  border: 1px solid var(--color-border-light);
}

.panel-seg-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  min-height: 30px;
  padding: 4px 8px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--color-text-secondary);
  font-family: var(--font-family);
  font-size: var(--font-size-xs);
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  touch-action: manipulation;
  transition: background-color var(--transition-fast), color var(--transition-fast), box-shadow var(--transition-fast);
}

.panel-seg-btn:hover:not(.active):not(:disabled) {
  color: var(--color-text-primary);
}

.panel-seg-btn.active {
  background: var(--color-bg-secondary);
  color: var(--color-text-primary);
  font-weight: 600;
  box-shadow: 0 1px 3px var(--color-shadow);
}

.panel-seg-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.style-swatch {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
}

.swatch-minimal {
  background: #18181b;
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.2);
}

:global([data-theme="dark"]) .swatch-minimal {
  background: #f4f4f5;
  box-shadow: none;
}

.swatch-classic {
  background: #26717a;
}

:global([data-theme="dark"]) .swatch-classic {
  background: #74c2c4;
}

@media (max-width: 768px) {
  .display-menu-trigger {
    width: 44px;
    height: 44px;
  }

  .display-panel {
    width: 240px;
    padding: 12px;
    gap: 12px;
  }

  .panel-seg-btn {
    min-height: 38px;
    font-size: var(--font-size-xs);
  }
}
</style>
