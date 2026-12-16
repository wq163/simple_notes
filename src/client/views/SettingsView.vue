<template>
  <div class="settings-view manage-container-narrow">
    <div class="page-header">
      <div>
        <h1 class="page-title">设置</h1>
        <p class="page-subtitle">外观偏好、排版字号与数据备份管理</p>
      </div>
    </div>

    <div class="settings-sections">
      <!-- Appearance -->
      <div class="settings-card card">
        <h2 class="settings-section-title">外观与排版</h2>

        <div class="setting-item">
          <div class="setting-label">
            <span class="setting-name">主题模式</span>
            <span class="setting-desc">切换浅色或深色界面</span>
          </div>
          <div class="segmented-control">
            <button
              type="button"
              class="segmented-btn"
              :class="{ active: settingsStore.theme === 'light' }"
              :aria-pressed="settingsStore.theme === 'light'"
              @click="updateTheme('light')"
            >
              <Sun :size="15" :stroke-width="1.75" aria-hidden="true" />
              浅色
            </button>
            <button
              type="button"
              class="segmented-btn"
              :class="{ active: settingsStore.theme === 'dark' }"
              :aria-pressed="settingsStore.theme === 'dark'"
              @click="updateTheme('dark')"
            >
              <Moon :size="15" :stroke-width="1.75" aria-hidden="true" />
              深色
            </button>
          </div>
        </div>

        <div class="setting-item">
          <div class="setting-label">
            <span class="setting-name">界面风格</span>
            <span class="setting-desc">纯白画布与无描边灰块极简风格，或切回经典青绿风格（仅本设备生效）</span>
          </div>
          <div class="segmented-control">
            <button
              type="button"
              class="segmented-btn"
              :class="{ active: settingsStore.uiStyle === 'minimal' }"
              :aria-pressed="settingsStore.uiStyle === 'minimal'"
              @click="settingsStore.setUiStyle('minimal')"
            >
              <LayoutGrid :size="15" :stroke-width="1.75" aria-hidden="true" />
              极简
            </button>
            <button
              type="button"
              class="segmented-btn"
              :class="{ active: settingsStore.uiStyle === 'classic' }"
              :aria-pressed="settingsStore.uiStyle === 'classic'"
              @click="settingsStore.setUiStyle('classic')"
            >
              <Palette :size="15" :stroke-width="1.75" aria-hidden="true" />
              经典
            </button>
          </div>
        </div>

        <div class="setting-item">
          <div class="setting-label">
            <span class="setting-name">笔记列表样式</span>
            <span class="setting-desc">工作区左侧列表展示风格</span>
          </div>
          <div class="segmented-control">
            <button
              type="button"
              class="segmented-btn"
              :class="{ active: settingsStore.noteListStyle === 'cards' }"
              :aria-pressed="settingsStore.noteListStyle === 'cards'"
              @click="settingsStore.setNoteListStyle('cards')"
            >
              <LayoutList :size="15" :stroke-width="1.75" aria-hidden="true" />
              卡片
            </button>
            <button
              type="button"
              class="segmented-btn"
              :class="{ active: settingsStore.noteListStyle === 'flat' }"
              :aria-pressed="settingsStore.noteListStyle === 'flat'"
              @click="settingsStore.setNoteListStyle('flat')"
            >
              <List :size="15" :stroke-width="1.75" aria-hidden="true" />
              分隔线
            </button>
          </div>
        </div>

        <div class="setting-item">
          <div class="setting-label">
            <span class="setting-name">基础字号</span>
            <span class="setting-desc">影响正文与界面的全局文字大小</span>
          </div>
          <div class="font-size-stepper" role="group" aria-label="基础字号调节">
            <button
              type="button"
              class="stepper-btn"
              :disabled="settingsStore.fontSize <= minFontSize || updatingFontSize"
              aria-label="减小字号"
              title="减小字号"
              @click="stepFontSize(-1)"
            >
              <Minus :size="15" :stroke-width="1.75" aria-hidden="true" />
            </button>
            <span class="font-size-value tabular-nums" aria-live="polite">{{ settingsStore.fontSize }}px</span>
            <button
              type="button"
              class="stepper-btn"
              :disabled="settingsStore.fontSize >= maxFontSize || updatingFontSize"
              aria-label="增大字号"
              title="增大字号"
              @click="stepFontSize(1)"
            >
              <Plus :size="15" :stroke-width="1.75" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      <section class="settings-card card" aria-labelledby="open-api-heading">
        <h2 id="open-api-heading" class="settings-section-title">开放 API</h2>
        <OpenApiSettings />
      </section>

      <!-- Data -->
      <div class="settings-card card">
        <h2 class="settings-section-title">数据与备份</h2>

        <div class="setting-item">
          <div class="setting-label">
            <span class="setting-name">导出数据</span>
            <span class="setting-desc">将所有笔记与附件打包导出为 ZIP 文件</span>
          </div>
          <button class="btn btn-secondary btn-sm" @click="exportData" :disabled="exporting">
            <Download :size="15" :stroke-width="1.75" aria-hidden="true" />
            {{ exporting ? '导出中...' : '导出 ZIP' }}
          </button>
        </div>

        <!-- Remote Backup (Admin Only) -->
        <div v-if="authStore.isAdmin" class="setting-item">
          <div class="setting-label">
            <span class="setting-name">S3 远程备份</span>
            <span class="setting-desc">将整个数据目录备份至 S3 兼容对象存储</span>
          </div>
          <div class="setting-actions">
            <button class="btn btn-secondary btn-sm" @click="openBackupConfig">
              <Settings :size="15" :stroke-width="1.75" aria-hidden="true" />
              配置
            </button>
            <button class="btn btn-primary btn-sm" @click="runBackup" :disabled="backingUp">
              <CloudUpload :size="15" :stroke-width="1.75" aria-hidden="true" />
              {{ backingUp ? '备份中...' : '立即备份' }}
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- S3 Config Modal -->
    <div v-if="showS3Modal" class="modal-overlay" @click.self="closeS3Modal">
      <div ref="dialogRef" class="modal-content s3-modal" role="dialog" aria-modal="true" aria-labelledby="s3-dialog-title" tabindex="-1">
        <div class="modal-header">
          <h3 id="s3-dialog-title" class="modal-title">S3 备份配置</h3>
          <button class="btn btn-ghost btn-icon" @click="closeS3Modal" aria-label="关闭">
            <X :size="18" :stroke-width="1.75" aria-hidden="true" />
          </button>
        </div>
        <div class="s3-modal-body">
          <div class="form-group">
            <label class="form-label" for="s3-endpoint">S3 Endpoint</label>
            <input id="s3-endpoint" v-model="s3Form.s3Endpoint" class="form-input font-mono" placeholder="https://s3.amazonaws.com" data-autofocus />
          </div>
          <div class="form-group">
            <label class="form-label" for="s3-region">Region</label>
            <input id="s3-region" v-model="s3Form.s3Region" class="form-input font-mono" placeholder="us-east-1" />
          </div>
          <div class="form-group">
            <label class="form-label" for="s3-bucket">Bucket</label>
            <input id="s3-bucket" v-model="s3Form.s3Bucket" class="form-input font-mono" placeholder="my-notes-backup" />
          </div>
          <div class="form-group">
            <label class="form-label" for="s3-access-key">Access Key</label>
            <input id="s3-access-key" v-model="s3Form.s3AccessKey" class="form-input font-mono" placeholder="AKIAIOSFODNN7EXAMPLE" />
          </div>
          <div class="form-group">
            <label class="form-label" for="s3-secret-key">Secret Key</label>
            <input id="s3-secret-key" v-model="s3Form.s3SecretKey" type="password" class="form-input font-mono" placeholder="输入新密钥或保留 ****" />
          </div>
          <div class="form-row">
            <div class="form-group form-group-half">
              <label class="form-label" for="s3-path-prefix">路径前缀</label>
              <input id="s3-path-prefix" v-model="s3Form.s3PathPrefix" class="form-input font-mono" placeholder="notes-backup" />
            </div>
            <div class="form-group form-group-half">
              <label class="form-label" for="s3-retention-count">保留数量</label>
              <input id="s3-retention-count" v-model.number="s3Form.retentionCount" type="number" min="1" max="100" class="form-input tabular-nums" />
            </div>
          </div>
        </div>
        <div class="modal-footer s3-modal-footer">
          <button class="btn btn-ghost btn-sm" @click="testS3Connection" :disabled="testingConnection">
            <Link2 :size="15" :stroke-width="1.75" aria-hidden="true" />
            {{ testingConnection ? '测试中...' : '测试连接（不保存）' }}
          </button>
          <div class="modal-footer-right">
            <button class="btn btn-secondary btn-sm" @click="closeS3Modal">取消</button>
            <button class="btn btn-primary btn-sm" @click="saveS3Config" :disabled="savingConfig">
              {{ savingConfig ? '保存中...' : '保存' }}
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, inject } from 'vue';
import { CloudUpload, Download, LayoutGrid, LayoutList, Link2, List, Minus, Moon, Palette, Plus, Settings, Sun, X } from '@lucide/vue';
import { useSettingsStore } from '@/stores/settings';
import { useAuthStore } from '@/stores/auth';
import api from '@/api';
import OpenApiSettings from '@/components/OpenApiSettings.vue';
import { useModalFocus } from '@/composables/useModalFocus';
import type { ConfirmFn } from '@/composables/useConfirm';

const settingsStore = useSettingsStore();
const authStore = useAuthStore();
const showToast = inject<(msg: string, type: string) => void>('showToast')!;
const confirmAction = inject<ConfirmFn>('confirmAction')!;
const exporting = ref(false);
const minFontSize = 12;
const maxFontSize = 24;
const updatingFontSize = ref(false);

// Backup state
const backingUp = ref(false);
const showS3Modal = ref(false);
const testingConnection = ref(false);
const savingConfig = ref(false);

const s3Form = ref({
  s3Endpoint: '',
  s3Region: 'us-east-1',
  s3Bucket: '',
  s3AccessKey: '',
  s3SecretKey: '',
  s3PathPrefix: 'notes-backup',
  retentionCount: 5,
});

function closeS3Modal() {
  showS3Modal.value = false;
}

const { dialogRef } = useModalFocus(showS3Modal, closeS3Modal);

// ---- Settings handlers ----

async function updateTheme(theme: 'light' | 'dark') {
  try {
    await settingsStore.updateSettings({ theme });
  } catch {
    showToast('设置保存失败', 'error');
  }
}

async function stepFontSize(delta: number) {
  const nextSize = Math.min(maxFontSize, Math.max(minFontSize, settingsStore.fontSize + delta));
  if (nextSize === settingsStore.fontSize || updatingFontSize.value) return;
  updatingFontSize.value = true;
  try {
    await settingsStore.updateSettings({ fontSize: nextSize });
  } catch {
    showToast('设置保存失败', 'error');
  } finally {
    updatingFontSize.value = false;
  }
}

async function exportData() {
  exporting.value = true;
  try {
    const response = await api.get('/export', { responseType: 'blob' });
    const url = window.URL.createObjectURL(new Blob([response.data]));
    const link = document.createElement('a');
    link.href = url;
    link.download = `notes-export-${new Date().toISOString().slice(0, 10)}.zip`;
    link.click();
    window.URL.revokeObjectURL(url);
    showToast('导出成功', 'success');
  } catch {
    showToast('导出失败', 'error');
  } finally {
    exporting.value = false;
  }
}

// ---- Backup handlers ----

async function openBackupConfig() {
  try {
    const { data } = await api.get('/admin/backup/config');
    applyBackupConfig(data);
    showS3Modal.value = true;
  } catch (e: any) {
    showToast(e.response?.data?.error || '备份配置读取失败，请检查服务连接', 'error');
  }
}

function applyBackupConfig(data: any) {
  s3Form.value = {
    s3Endpoint: data.s3Endpoint || '',
    s3Region: data.s3Region || 'us-east-1',
    s3Bucket: data.s3Bucket || '',
    s3AccessKey: data.s3AccessKey || '',
    s3SecretKey: data.s3SecretKey || '',
    s3PathPrefix: data.s3PathPrefix || 'notes-backup',
    retentionCount: data.retentionCount || 5,
  };
}

function backupConfigMatches(submitted: typeof s3Form.value, persisted: any) {
  return persisted.s3Endpoint === submitted.s3Endpoint
    && (persisted.s3Region || 'us-east-1') === (submitted.s3Region || 'us-east-1')
    && persisted.s3Bucket === submitted.s3Bucket
    && persisted.s3AccessKey === submitted.s3AccessKey
    && (persisted.s3PathPrefix || 'notes-backup') === (submitted.s3PathPrefix || 'notes-backup')
    && Number(persisted.retentionCount || 5) === Number(submitted.retentionCount || 5)
    && persisted.s3SecretKey === (submitted.s3SecretKey ? '****' : '');
}

async function saveS3Config() {
  savingConfig.value = true;
  let configWritten = false;
  try {
    const submitted = { ...s3Form.value };
    await api.put('/admin/backup/config', submitted);
    configWritten = true;
    const { data } = await api.get('/admin/backup/config');
    if (!backupConfigMatches(submitted, data)) {
      throw new Error('备份配置回读结果不一致');
    }
    applyBackupConfig(data);
    showToast('备份配置已保存', 'success');
    closeS3Modal();
  } catch (e: any) {
    const fallback = configWritten
      ? '配置已提交，但数据库回读验证失败，请重试'
      : '保存失败';
    showToast(e.response?.data?.error || e.message || fallback, 'error');
  } finally {
    savingConfig.value = false;
  }
}

async function testS3Connection() {
  testingConnection.value = true;
  try {
    const { data } = await api.post('/admin/backup/test', s3Form.value);
    showToast(data.message || '连接成功', 'success');
  } catch (e: any) {
    showToast(e.response?.data?.error || '连接测试失败', 'error');
  } finally {
    testingConnection.value = false;
  }
}

async function runBackup() {
  const confirmed = await confirmAction({
    title: '执行 S3 远程备份',
    message: '将把整个数据目录打包上传到已配置的 S3 对象存储，并按保留策略清理旧备份。',
    confirmText: '开始备份',
    danger: false,
  });
  if (!confirmed) return;
  backingUp.value = true;
  try {
    const { data } = await api.post('/admin/backup/run');
    const sizeMB = ((data.fileSize || 0) / 1024 / 1024).toFixed(2);
    showToast(`备份成功！文件: ${data.fileName}（${sizeMB} MB），远端共保留 ${data.totalBackups} 个备份`, 'success');
  } catch (e: any) {
    showToast(e.response?.data?.error || '备份失败', 'error');
  } finally {
    backingUp.value = false;
  }
}
</script>

<style scoped>
.settings-sections {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.settings-card {
  padding: 20px 22px;
}

.settings-section-title {
  font-size: var(--font-size-sm);
  font-weight: 600;
  color: var(--color-text-primary);
  margin-bottom: 0;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--color-card-divider);
}

.setting-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 0;
  gap: var(--spacing-md);
}

.setting-item:last-child {
  padding-bottom: 0;
}

.setting-item + .setting-item {
  border-top: 1px solid var(--color-card-divider);
}

.setting-label {
  flex: 1;
  min-width: 0;
}

.setting-name {
  display: block;
  font-weight: 500;
  font-size: var(--font-size-sm);
  color: var(--color-text-primary);
}

.setting-desc {
  display: block;
  font-size: var(--font-size-xs);
  color: var(--color-text-muted);
  margin-top: 2px;
}

.setting-actions {
  display: flex;
  gap: 8px;
  flex-shrink: 0;
}

.segmented-control {
  display: inline-flex;
  background: var(--color-control-track);
  border: 1px solid var(--color-border-light);
  border-radius: var(--radius-sm);
  padding: 3px;
  flex-shrink: 0;
}

.segmented-btn {
  padding: 5px 12px;
  border: none;
  border-radius: 6px;
  background: transparent;
  font-size: var(--font-size-xs);
  font-weight: 500;
  cursor: pointer;
  transition: background-color var(--transition-fast), color var(--transition-fast), box-shadow var(--transition-fast);
  color: var(--color-text-secondary);
  font-family: var(--font-family);
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.segmented-btn:hover:not(.active) {
  color: var(--color-text-primary);
}

.segmented-btn.active {
  background: var(--color-control-active);
  color: var(--color-text-primary);
  box-shadow: 0 1px 3px var(--color-shadow);
}

.font-size-stepper {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  background: var(--color-control-track);
  border: 1px solid var(--color-border-light);
  border-radius: var(--radius-sm);
  padding: 3px;
  flex-shrink: 0;
}

.stepper-btn {
  width: 30px;
  height: 28px;
  padding: 0;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--color-text-secondary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  touch-action: manipulation;
  transition: background-color var(--transition-fast), color var(--transition-fast), box-shadow var(--transition-fast), transform var(--transition-fast);
}

.stepper-btn:hover:not(:disabled) {
  background: var(--color-control-active);
  color: var(--color-text-primary);
  box-shadow: 0 1px 3px var(--color-shadow);
}

.stepper-btn:active:not(:disabled) {
  transform: scale(0.96);
}

.stepper-btn:disabled {
  opacity: 0.38;
  cursor: not-allowed;
}

.font-size-value {
  min-width: 48px;
  padding: 0 6px;
  text-align: center;
  font-size: var(--font-size-xs);
  font-weight: 600;
  color: var(--color-text-primary);
  user-select: none;
}

:global([data-style="minimal"]) .settings-section-title {
  font-weight: 650;
  letter-spacing: -0.015em;
}

:global([data-style="minimal"]) .setting-name {
  font-weight: 600;
}

:global([data-style="minimal"]) .segmented-control,
:global([data-style="minimal"]) .font-size-stepper {
  border-color: transparent;
}

.s3-modal {
  max-width: 500px;
}

.s3-modal-body {
  display: flex;
  flex-direction: column;
}

.form-row {
  display: flex;
  gap: 12px;
}

.form-group-half {
  flex: 1;
  min-width: 0;
}

.s3-modal-footer {
  justify-content: space-between;
  padding-top: var(--spacing-md);
  border-top: 1px solid var(--color-border-light);
}

.modal-footer-right {
  display: flex;
  gap: 8px;
}

@media (max-width: 768px) {
  .setting-item {
    flex-direction: column;
    align-items: flex-start;
    gap: 10px;
  }

  .segmented-btn {
    min-height: 38px;
  }

  .stepper-btn {
    width: 38px;
    height: 38px;
  }

  .font-size-value {
    min-width: 54px;
    font-size: var(--font-size-sm);
  }

  .s3-modal-footer {
    flex-direction: column;
    align-items: stretch;
  }

  .modal-footer-right {
    justify-content: flex-end;
  }
}

@media (max-width: 480px) {
  .form-row {
    flex-direction: column;
    gap: 0;
  }
}
</style>
