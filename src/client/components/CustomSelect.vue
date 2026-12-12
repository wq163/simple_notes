<template>
  <div ref="rootRef" class="custom-select" :class="{ open, compact, full: fullWidth }">
    <button
      :id="id"
      ref="triggerRef"
      type="button"
      class="custom-select-trigger"
      :aria-label="ariaLabel"
      aria-haspopup="listbox"
      :aria-expanded="open"
      :disabled="disabled"
      @click="toggle"
      @keydown="onTriggerKeydown"
    >
      <span class="custom-select-value" :class="{ placeholder: !selectedOption }">
        <span v-if="selectedOption?.prefix" class="custom-select-prefix">{{ selectedOption.prefix }}</span>
        <span class="custom-select-label">{{ selectedOption ? selectedOption.label : placeholder }}</span>
      </span>
      <ChevronDown class="custom-select-chevron" :size="15" :stroke-width="1.75" aria-hidden="true" />
    </button>

    <div
      v-if="open"
      ref="menuRef"
      class="custom-select-menu"
      role="listbox"
      :aria-label="ariaLabel"
      tabindex="-1"
      @keydown="onMenuKeydown"
    >
      <button
        v-for="(option, index) in options"
        :key="option.value"
        type="button"
        class="custom-select-option"
        :class="{
          selected: option.value === modelValue,
          highlighted: index === highlightedIndex,
        }"
        role="option"
        :aria-selected="option.value === modelValue"
        @mouseenter="highlightedIndex = index"
        @click="select(option.value)"
      >
        <span class="option-text">
          <span v-if="option.prefix" class="option-prefix">{{ option.prefix }}</span>
          <span class="option-label">{{ option.label }}</span>
        </span>
        <Check
          v-if="option.value === modelValue"
          class="option-check"
          :size="15"
          :stroke-width="2"
          aria-hidden="true"
        />
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import { Check, ChevronDown } from '@lucide/vue';

export interface SelectOption {
  value: string;
  label: string;
  prefix?: string;
}

const props = withDefaults(defineProps<{
  modelValue: string;
  options: SelectOption[];
  placeholder?: string;
  ariaLabel?: string;
  id?: string;
  disabled?: boolean;
  compact?: boolean;
  fullWidth?: boolean;
}>(), {
  placeholder: '请选择',
  ariaLabel: '选择项',
  disabled: false,
  compact: false,
  fullWidth: false,
});

const emit = defineEmits<{
  'update:modelValue': [value: string];
}>();

const rootRef = ref<HTMLElement | null>(null);
const triggerRef = ref<HTMLButtonElement | null>(null);
const menuRef = ref<HTMLElement | null>(null);
const open = ref(false);
const highlightedIndex = ref(0);

const selectedOption = computed(() =>
  props.options.find(option => option.value === props.modelValue) || null,
);

function openMenu() {
  if (props.disabled || !props.options.length) return;
  const currentIdx = props.options.findIndex(option => option.value === props.modelValue);
  highlightedIndex.value = currentIdx >= 0 ? currentIdx : 0;
  open.value = true;
  void nextTick(() => {
    menuRef.value?.focus();
    const activeEl = menuRef.value?.querySelector<HTMLElement>('.custom-select-option.selected');
    activeEl?.scrollIntoView({ block: 'nearest' });
  });
}

function closeMenu(restoreFocus = false) {
  if (!open.value) return;
  open.value = false;
  if (restoreFocus) triggerRef.value?.focus();
}

function toggle() {
  if (open.value) closeMenu();
  else openMenu();
}

function select(value: string) {
  emit('update:modelValue', value);
  closeMenu(true);
}

function onTriggerKeydown(event: KeyboardEvent) {
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    openMenu();
  }
}

function onMenuKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    event.preventDefault();
    event.stopPropagation();
    closeMenu(true);
    return;
  }
  if (event.key === 'ArrowDown') {
    event.preventDefault();
    highlightedIndex.value = (highlightedIndex.value + 1) % props.options.length;
    return;
  }
  if (event.key === 'ArrowUp') {
    event.preventDefault();
    highlightedIndex.value = (highlightedIndex.value - 1 + props.options.length) % props.options.length;
    return;
  }
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    const option = props.options[highlightedIndex.value];
    if (option) select(option.value);
    return;
  }
  if (event.key === 'Tab') {
    closeMenu();
  }
}

function handleOutsidePointerDown(event: PointerEvent) {
  if (!rootRef.value?.contains(event.target as Node)) {
    closeMenu();
  }
}

onMounted(() => document.addEventListener('pointerdown', handleOutsidePointerDown));
onBeforeUnmount(() => document.removeEventListener('pointerdown', handleOutsidePointerDown));
</script>

<style scoped>
.custom-select {
  position: relative;
  display: inline-block;
  min-width: 0;
}

.custom-select.full {
  display: block;
  width: 100%;
}

.custom-select-trigger {
  width: 100%;
  min-height: 40px;
  padding: 0 12px;
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  background: var(--color-bg-input);
  color: var(--color-text-primary);
  font-family: var(--font-family);
  font-size: var(--font-size-sm);
  text-align: left;
  cursor: pointer;
  transition: border-color var(--transition-fast), background-color var(--transition-fast),
    box-shadow var(--transition-fast);
}

.custom-select.compact .custom-select-trigger {
  min-height: 32px;
  padding: 0 10px;
  border-color: var(--color-border-light);
  background: transparent;
}

.custom-select-trigger:hover:not(:disabled) {
  border-color: var(--color-border);
  background: var(--color-bg-hover);
}

.custom-select.open .custom-select-trigger {
  background: var(--color-bg-secondary);
  border-color: var(--color-accent);
  box-shadow: 0 0 0 3px var(--color-accent-light);
}

.custom-select-trigger:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.custom-select-value {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
  flex: 1;
  overflow: hidden;
}

.custom-select-value.placeholder {
  color: var(--color-text-muted);
}

.custom-select-prefix {
  color: var(--color-text-muted);
  font-size: var(--font-size-xs);
  white-space: nowrap;
  flex-shrink: 1;
  overflow: hidden;
  text-overflow: ellipsis;
}

.custom-select-prefix::after {
  content: '/';
  margin-left: 5px;
  opacity: 0.6;
}

.custom-select-label {
  color: var(--color-text-primary);
  font-weight: 500;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.custom-select-chevron {
  flex: none;
  color: var(--color-text-muted);
  transition: transform var(--transition-fast);
}

.custom-select.open .custom-select-chevron {
  transform: rotate(180deg);
  color: var(--color-accent);
}

.custom-select-menu {
  position: absolute;
  top: calc(100% + 6px);
  left: 0;
  min-width: max(100%, 200px);
  max-width: min(320px, calc(100vw - 32px));
  max-height: 260px;
  overflow-y: auto;
  padding: 4px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-bg-secondary);
  box-shadow: 0 12px 32px var(--color-shadow-lg);
  z-index: 40;
  outline: none;
  animation: fadeIn 0.12s ease;
}

.custom-select-option {
  width: 100%;
  min-height: 36px;
  padding: 6px 10px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--color-text-primary);
  font-family: var(--font-family);
  font-size: var(--font-size-sm);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  text-align: left;
  cursor: pointer;
  transition: background-color var(--transition-fast), color var(--transition-fast);
}

.custom-select-option.highlighted {
  background: var(--color-bg-hover);
}

.custom-select-option.selected {
  background: var(--color-accent-light);
  color: var(--color-accent);
  font-weight: 500;
}

.option-text {
  display: inline-flex;
  align-items: baseline;
  gap: 5px;
  min-width: 0;
  flex: 1;
  overflow: hidden;
}

.option-prefix {
  font-size: var(--font-size-xs);
  color: var(--color-text-muted);
  white-space: nowrap;
  flex-shrink: 1;
  overflow: hidden;
  text-overflow: ellipsis;
}

.option-prefix::after {
  content: '/';
  margin-left: 5px;
  opacity: 0.55;
}

.option-label {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.option-check {
  flex: none;
  color: var(--color-accent);
}

@media (max-width: 768px) {
  .custom-select.compact .custom-select-trigger {
    min-height: 40px;
    background: var(--color-bg-input);
    border-color: transparent;
    padding: 0 10px;
  }

  .custom-select-option {
    min-height: 44px;
  }
}
</style>
