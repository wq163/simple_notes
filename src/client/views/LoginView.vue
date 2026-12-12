<template>
  <div class="login-page">
    <button
      type="button"
      class="btn btn-ghost btn-icon login-theme-btn"
      :aria-label="settingsStore.theme === 'dark' ? '切换浅色模式' : '切换深色模式'"
      :title="settingsStore.theme === 'dark' ? '切换浅色模式' : '切换深色模式'"
      @click="toggleTheme"
    >
      <Sun v-if="settingsStore.theme === 'dark'" :size="18" :stroke-width="1.75" aria-hidden="true" />
      <Moon v-else :size="18" :stroke-width="1.75" aria-hidden="true" />
    </button>

    <div class="login-container">
      <div class="login-card">
        <div class="login-header">
          <div class="login-logo-badge" aria-hidden="true">
            <NotebookPen :size="26" :stroke-width="1.75" />
          </div>
          <h1 class="login-title">Simple Notes</h1>
          <p class="login-subtitle">简洁优雅的个人记事应用</p>
        </div>

        <form @submit.prevent="handleLogin" class="login-form">
          <div class="form-group">
            <label class="form-label" for="login-username">用户名</label>
            <input
              id="login-username"
              v-model="username"
              class="form-input"
              type="text"
              placeholder="请输入用户名"
              autocomplete="username"
              autofocus
            />
          </div>

          <div class="form-group">
            <label class="form-label" for="login-password">密码</label>
            <input
              id="login-password"
              v-model="password"
              class="form-input"
              type="password"
              placeholder="请输入密码"
              autocomplete="current-password"
            />
          </div>

          <div class="form-group remember-group">
            <label class="checkbox-label">
              <input v-model="rememberMe" type="checkbox" />
              <span>记住登录状态</span>
            </label>
          </div>

          <button type="submit" class="btn btn-primary login-btn" :disabled="loading">
            {{ loading ? '登录中...' : '登录' }}
          </button>

          <p v-if="error" class="login-error" role="alert">
            <AlertCircle :size="15" :stroke-width="1.75" aria-hidden="true" />
            <span>{{ error }}</span>
          </p>
        </form>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { AlertCircle, Moon, NotebookPen, Sun } from '@lucide/vue';
import { useAuthStore } from '@/stores/auth';
import { useSettingsStore } from '@/stores/settings';

const router = useRouter();
const authStore = useAuthStore();
const settingsStore = useSettingsStore();

const username = ref('');
const password = ref('');
const rememberMe = ref(false);
const loading = ref(false);
const error = ref('');

function toggleTheme() {
  const next = settingsStore.theme === 'dark' ? 'light' : 'dark';
  settingsStore.theme = next;
  localStorage.setItem('theme', next);
  settingsStore.applyTheme();
}

async function handleLogin() {
  if (!username.value || !password.value) {
    error.value = '请输入用户名和密码';
    return;
  }

  loading.value = true;
  error.value = '';

  try {
    await authStore.login(username.value, password.value, rememberMe.value);
    await settingsStore.fetchSettings();
    router.push('/');
  } catch (e: any) {
    error.value = e.response?.data?.error || '登录失败';
  } finally {
    loading.value = false;
  }
}
</script>

<style scoped>
.login-page {
  position: relative;
  height: 100%;
  overflow-y: auto;
  display: flex;
  align-items: flex-start;
  justify-content: center;
  background-color: var(--color-bg-primary);
  background-image: radial-gradient(ellipse 70% 45% at 50% 0%, var(--color-accent-light), transparent);
  padding: var(--spacing-md);
}

.login-theme-btn {
  position: fixed;
  top: 16px;
  right: 16px;
  z-index: 2;
}

.login-container {
  width: 100%;
  max-width: 396px;
  margin: auto;
}

.login-card {
  background: var(--color-bg-secondary);
  border: 1px solid var(--color-border-light);
  border-radius: var(--radius-lg);
  padding: 36px 32px 32px;
  box-shadow: 0 12px 36px var(--color-shadow);
  animation: slideUp 0.28s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.login-header {
  text-align: center;
  margin-bottom: 28px;
}

.login-logo-badge {
  width: 52px;
  height: 52px;
  margin: 0 auto 14px;
  border-radius: var(--radius-md);
  background: var(--color-accent-light);
  color: var(--color-accent);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.login-title {
  font-size: var(--font-size-xl);
  font-weight: 700;
  letter-spacing: -0.02em;
  color: var(--color-text-primary);
}

.login-subtitle {
  color: var(--color-text-muted);
  font-size: var(--font-size-xs);
  margin-top: 4px;
}

.login-form {
  display: flex;
  flex-direction: column;
}

.remember-group {
  margin-bottom: 20px;
}

.checkbox-label {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  font-size: var(--font-size-xs);
  color: var(--color-text-secondary);
  user-select: none;
}

.checkbox-label input[type="checkbox"] {
  width: 15px;
  height: 15px;
  accent-color: var(--color-accent);
  cursor: pointer;
}

.login-btn {
  width: 100%;
  height: 42px;
  font-size: var(--font-size-sm);
  font-weight: 600;
}

.login-error {
  margin-top: 14px;
  padding: 8px 12px;
  border-radius: var(--radius-sm);
  background: var(--color-danger-subtle);
  color: var(--color-danger);
  font-size: var(--font-size-xs);
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
}

@media (max-width: 480px) {
  .login-card {
    padding: 28px 22px 24px;
  }
}
</style>
