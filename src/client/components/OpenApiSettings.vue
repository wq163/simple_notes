<template>
  <div class="open-api-settings">

    <div v-if="loading" class="setting-desc" role="status">正在读取开放 API 设置…</div>
    <div v-else-if="!credentials" class="open-api-row">
      <span class="setting-desc" role="alert">开放 API 设置读取失败</span>
      <button type="button" class="btn btn-secondary btn-sm" @click="loadCredentials">重试</button>
    </div>
    <template v-else>
      <p class="setting-desc">将接入地址提供给 agent 读取 OpenAPI 规格，并将 token 配置为 Bearer 凭证。</p>
      <div class="open-api-field">
        <label class="setting-name" for="open-api-url">接入地址</label>
        <div class="open-api-row">
          <input id="open-api-url" ref="urlInput" class="form-input font-mono" :value="endpoint" readonly />
          <button type="button" class="btn btn-secondary btn-sm" @click="copy(urlInput, '接入地址')">复制</button>
        </div>
      </div>
      <div v-if="credentials.token" class="open-api-field">
        <label class="setting-name" for="open-api-token">Token</label>
        <div class="open-api-row">
          <input id="open-api-token" ref="tokenInput" class="form-input font-mono" :value="credentials.token" readonly />
          <button type="button" class="btn btn-secondary btn-sm" @click="copy(tokenInput, 'Token')">复制</button>
        </div>
        <div class="open-api-actions">
          <button type="button" class="btn btn-secondary btn-sm" :disabled="busy" @click="changeToken('rotate')">重新生成</button>
          <button type="button" class="btn btn-secondary btn-sm" :disabled="busy" @click="changeToken('revoke')">撤销</button>
        </div>
      </div>
      <div v-else class="open-api-row">
        <span class="setting-desc">尚未生成 token</span>
        <button type="button" class="btn btn-primary btn-sm" :disabled="busy" @click="changeToken('generate')">
          {{ busy ? '生成中…' : '生成 token' }}
        </button>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, inject, onMounted, ref } from 'vue';
import api from '@/api';
import type { ConfirmFn } from '@/composables/useConfirm';

interface Credentials {
  path: string;
  token: string | null;
}

const showToast = inject<(message: string, type: string) => void>('showToast')!;
const confirmAction = inject<ConfirmFn>('confirmAction')!;
const tokenRoute = '/settings/open-api/token';
const credentials = ref<Credentials>();
const loading = ref(true);
const busy = ref(false);
const urlInput = ref<HTMLInputElement>();
const tokenInput = ref<HTMLInputElement>();
const endpoint = computed(() => credentials.value ? window.location.origin + credentials.value.path : '');

async function loadCredentials() {
  loading.value = true;
  try {
    const { data } = await api.get<Credentials>(tokenRoute);
    credentials.value = data;
  } catch {
    credentials.value = undefined;
  } finally {
    loading.value = false;
  }
}

async function changeToken(action: 'generate' | 'rotate' | 'revoke') {
  busy.value = true;
  try {
    if (action !== 'generate') {
      const rotating = action === 'rotate';
      const confirmed = await confirmAction({
        title: rotating ? '重新生成开放 API token' : '撤销开放 API token',
        message: rotating
          ? '当前 token 将立即失效。请将新 token 更新到已接入的 agent。'
          : '当前 token 将立即失效，已接入的 agent 将失去访问权限。',
        confirmText: rotating ? '重新生成' : '撤销',
        danger: true,
      });
      if (!confirmed) return;
    }

    const { data } = await api.post<Credentials>(`${tokenRoute}/${action}`);
    credentials.value = data;
    showToast(action === 'revoke' ? 'Token 已撤销' : 'Token 已生成', 'success');
  } catch {
    showToast('Token 操作失败，请检查当前状态', 'error');
    await loadCredentials();
  } finally {
    busy.value = false;
  }
}

async function copy(input: HTMLInputElement | undefined, label: string) {
  if (!input) return;
  try {
    await navigator.clipboard.writeText(input.value);
  } catch {
    input.select();
    if (!document.execCommand?.('copy')) {
      showToast('请手动复制已选中的内容', 'error');
      return;
    }
  }
  showToast(`${label}已复制`, 'success');
}

onMounted(loadCredentials);
</script>

<style scoped>
.open-api-settings,
.open-api-field {
  display: grid;
  gap: 0.75rem;
}

.open-api-settings {
  margin-top: 0.75rem;
}

.open-api-field {
  gap: 0.375rem;
}

.open-api-row,
.open-api-actions {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.open-api-row .form-input {
  flex: 1;
  min-width: 0;
}

.open-api-row .btn {
  flex: none;
}

.open-api-actions {
  flex-wrap: wrap;
}

.setting-name {
  font-size: var(--font-size-sm);
  font-weight: 500;
  color: var(--color-text-primary);
}

.setting-desc {
  margin: 0;
  font-size: var(--font-size-xs);
  color: var(--color-text-muted);
}
</style>
