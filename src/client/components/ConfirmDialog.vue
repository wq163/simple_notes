<template>
  <Teleport to="body">
    <div v-if="open" class="modal-overlay confirm-overlay" @click.self="emit('cancel')">
      <div
        ref="dialogRef"
        class="modal-content confirm-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        aria-describedby="confirm-dialog-message"
        tabindex="-1"
      >
        <div class="confirm-body">
          <div class="confirm-icon" :class="{ danger: options.danger }">
            <AlertTriangle v-if="options.danger" :size="20" :stroke-width="1.75" aria-hidden="true" />
            <Info v-else :size="20" :stroke-width="1.75" aria-hidden="true" />
          </div>
          <div class="confirm-text">
            <h2 id="confirm-dialog-title" class="confirm-title">{{ options.title }}</h2>
            <p id="confirm-dialog-message" class="confirm-message">{{ options.message }}</p>
          </div>
        </div>
        <div class="modal-footer confirm-footer">
          <button type="button" class="btn btn-secondary" data-autofocus @click="emit('cancel')">
            {{ options.cancelText || '取消' }}
          </button>
          <button
            type="button"
            class="btn"
            :class="options.danger ? 'btn-danger' : 'btn-primary'"
            @click="emit('confirm')"
          >
            {{ options.confirmText || '确定' }}
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { toRef } from 'vue';
import { AlertTriangle, Info } from '@lucide/vue';
import { useModalFocus } from '@/composables/useModalFocus';
import type { ConfirmOptions } from '@/composables/useConfirm';

const props = defineProps<{
  open: boolean;
  options: ConfirmOptions;
}>();

const emit = defineEmits<{
  confirm: [];
  cancel: [];
}>();

const { dialogRef } = useModalFocus(toRef(props, 'open'), () => emit('cancel'));
</script>

<style scoped>
.confirm-overlay {
  z-index: 1500;
}

.confirm-dialog {
  max-width: 400px;
}

.confirm-body {
  display: flex;
  align-items: flex-start;
  gap: 14px;
}

.confirm-icon {
  flex: none;
  width: 38px;
  height: 38px;
  border-radius: var(--radius-md);
  background: var(--color-accent-light);
  color: var(--color-accent);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.confirm-icon.danger {
  background: var(--color-danger-subtle);
  color: var(--color-danger);
}

.confirm-text {
  min-width: 0;
  flex: 1;
}

.confirm-title {
  font-size: var(--font-size-md);
  font-weight: 600;
  color: var(--color-text-primary);
  line-height: 1.4;
}

.confirm-message {
  margin-top: 6px;
  font-size: var(--font-size-sm);
  color: var(--color-text-secondary);
  line-height: 1.55;
}

.confirm-footer {
  margin-top: var(--spacing-lg);
}
</style>
