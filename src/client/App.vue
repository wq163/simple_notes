<template>
  <div id="app-root" :class="{ 'dark-mode': isDark }">
    <TransitionGroup
      name="toast"
      tag="div"
      class="toast-container"
      aria-live="polite"
      aria-atomic="false"
    >
      <div
        v-for="toast in toasts"
        :key="toast.id"
        class="toast"
        :class="`toast-${toast.type}`"
        role="status"
      >
        <CheckCircle2 v-if="toast.type === 'success'" class="toast-icon" :size="16" :stroke-width="1.75" aria-hidden="true" />
        <AlertCircle v-else-if="toast.type === 'error'" class="toast-icon" :size="16" :stroke-width="1.75" aria-hidden="true" />
        <Info v-else class="toast-icon" :size="16" :stroke-width="1.75" aria-hidden="true" />
        <span>{{ toast.message }}</span>
      </div>
    </TransitionGroup>

    <router-view />

    <ConfirmDialog
      :open="confirmState.open"
      :options="confirmState.options"
      @confirm="resolveConfirm(true)"
      @cancel="resolveConfirm(false)"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, provide, onMounted, computed } from 'vue';
import { AlertCircle, CheckCircle2, Info } from '@lucide/vue';
import { useSettingsStore } from '@/stores/settings';
import ConfirmDialog from '@/components/ConfirmDialog.vue';
import type { ConfirmFn, ConfirmOptions } from '@/composables/useConfirm';

const settingsStore = useSettingsStore();
const isDark = computed(() => settingsStore.theme === 'dark');

interface Toast {
  id: number;
  message: string;
  type: 'success' | 'error' | 'info';
}

const toasts = ref<Toast[]>([]);
let toastId = 0;

function showToast(message: string, type: 'success' | 'error' | 'info' = 'info') {
  const id = ++toastId;
  toasts.value.push({ id, message, type });
  setTimeout(() => {
    toasts.value = toasts.value.filter(t => t.id !== id);
  }, 3000);
}

const confirmState = reactive<{
  open: boolean;
  options: ConfirmOptions;
}>({
  open: false,
  options: {
    title: '',
    message: '',
  },
});

let confirmResolver: ((result: boolean) => void) | null = null;

const confirmAction: ConfirmFn = (options) => {
  if (confirmResolver) {
    confirmResolver(false);
    confirmResolver = null;
  }
  confirmState.options = options;
  confirmState.open = true;
  return new Promise<boolean>((resolve) => {
    confirmResolver = resolve;
  });
};

function resolveConfirm(result: boolean) {
  confirmState.open = false;
  const resolver = confirmResolver;
  confirmResolver = null;
  resolver?.(result);
}

provide('showToast', showToast);
provide('confirmAction', confirmAction);

onMounted(() => {
  settingsStore.applyTheme();
});
</script>

<style scoped>
#app-root {
  height: 100%;
}
</style>
