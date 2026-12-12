<template>
  <div class="account-view manage-container-narrow">
    <div class="page-header">
      <div>
        <h1 class="page-title">账号管理</h1>
        <p class="page-subtitle">个人资料、密码安全与登录会话</p>
      </div>
    </div>

    <div class="account-sections">
      <!-- Profile Summary & Edit -->
      <div class="settings-card card">
        <div class="profile-banner">
          <div class="profile-avatar">{{ authStore.user?.displayName?.charAt(0) || '?' }}</div>
          <div class="profile-meta">
            <div class="profile-name-row">
              <span class="profile-name">{{ authStore.user?.displayName || authStore.user?.username }}</span>
              <span class="role-badge">{{ authStore.user?.role === 'admin' ? '管理员' : '普通用户' }}</span>
            </div>
            <div class="profile-username font-mono">@{{ authStore.user?.username }}</div>
          </div>
        </div>

        <h2 class="settings-section-title">个人信息</h2>

        <div class="form-group">
          <label class="form-label" for="account-username">用户名</label>
          <input id="account-username" class="form-input font-mono" :value="authStore.user?.username" disabled />
        </div>

        <div class="form-group">
          <label class="form-label" for="display-name">显示名称</label>
          <input id="display-name" v-model="displayName" class="form-input" placeholder="输入显示名称" />
        </div>

        <button class="btn btn-primary btn-sm" @click="updateProfile" :disabled="!displayName.trim()">
          <Save :size="15" :stroke-width="1.75" aria-hidden="true" />
          保存修改
        </button>
      </div>

      <!-- Change Password -->
      <div class="settings-card card">
        <h2 class="settings-section-title">修改密码</h2>

        <div class="form-group">
          <label class="form-label" for="old-password">旧密码</label>
          <input id="old-password" v-model="oldPassword" class="form-input" type="password" placeholder="输入旧密码" />
        </div>

        <div class="form-group">
          <label class="form-label" for="new-password">新密码</label>
          <input id="new-password" v-model="newPassword" class="form-input" type="password" placeholder="输入新密码（至少4个字符）" />
        </div>

        <div class="form-group">
          <label class="form-label" for="confirm-password">确认新密码</label>
          <input id="confirm-password" v-model="confirmPassword" class="form-input" type="password" placeholder="再次输入新密码" />
        </div>

        <button class="btn btn-primary btn-sm" @click="changePassword">
          <KeyRound :size="15" :stroke-width="1.75" aria-hidden="true" />
          更新密码
        </button>
      </div>

      <!-- Logout -->
      <div class="settings-card card logout-card">
        <div class="logout-info">
          <div class="logout-title">退出当前账号</div>
          <div class="logout-desc">退出后将清除本设备的登录令牌</div>
        </div>
        <button class="btn btn-danger btn-sm" @click="handleLogout">
          <LogOut :size="15" :stroke-width="1.75" aria-hidden="true" />
          退出登录
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, inject } from 'vue';
import { useRouter } from 'vue-router';
import { KeyRound, LogOut, Save } from '@lucide/vue';
import { useAuthStore } from '@/stores/auth';
import api from '@/api';

const router = useRouter();
const authStore = useAuthStore();
const showToast = inject<(msg: string, type: string) => void>('showToast')!;

const displayName = ref('');
const oldPassword = ref('');
const newPassword = ref('');
const confirmPassword = ref('');

async function updateProfile() {
  try {
    await api.put('/users/me', { displayName: displayName.value.trim() });
    await authStore.fetchProfile();
    showToast('已更新', 'success');
  } catch (e: any) {
    showToast(e.response?.data?.error || '更新失败', 'error');
  }
}

async function changePassword() {
  if (!oldPassword.value || !newPassword.value) {
    showToast('请填写所有密码字段', 'error');
    return;
  }
  if (newPassword.value !== confirmPassword.value) {
    showToast('两次输入的新密码不一致', 'error');
    return;
  }
  if (newPassword.value.length < 4) {
    showToast('新密码至少4个字符', 'error');
    return;
  }

  try {
    await api.put('/users/me/password', {
      oldPassword: oldPassword.value,
      newPassword: newPassword.value,
    });
    showToast('密码已修改', 'success');
    oldPassword.value = '';
    newPassword.value = '';
    confirmPassword.value = '';
  } catch (e: any) {
    showToast(e.response?.data?.error || '修改失败', 'error');
  }
}

function handleLogout() {
  authStore.logout();
  router.push('/login');
}

onMounted(() => {
  displayName.value = authStore.user?.displayName || '';
});
</script>

<style scoped>
.account-sections {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.settings-card {
  padding: 20px 22px;
}

.profile-banner {
  display: flex;
  align-items: center;
  gap: 14px;
  padding-bottom: 18px;
  margin-bottom: 18px;
  border-bottom: 1px solid var(--color-border-light);
}

.profile-avatar {
  width: 46px;
  height: 46px;
  border-radius: var(--radius-full);
  background: var(--color-accent);
  color: var(--color-on-accent);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: var(--font-size-lg);
  font-weight: 600;
  flex-shrink: 0;
}

.profile-meta {
  min-width: 0;
}

.profile-name-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.profile-name {
  font-size: var(--font-size-md);
  font-weight: 600;
  color: var(--color-text-primary);
}

.role-badge {
  font-size: 11px;
  font-weight: 500;
  padding: 2px 8px;
  border-radius: var(--radius-full);
  background: var(--color-accent-light);
  color: var(--color-accent);
}

.profile-username {
  margin-top: 2px;
  font-size: var(--font-size-xs);
  color: var(--color-text-muted);
}

.settings-section-title {
  font-size: var(--font-size-sm);
  font-weight: 600;
  color: var(--color-text-primary);
  margin-bottom: 16px;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--color-border-light);
}

.logout-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--spacing-md);
}

.logout-title {
  font-size: var(--font-size-sm);
  font-weight: 500;
  color: var(--color-text-primary);
}

.logout-desc {
  margin-top: 2px;
  font-size: var(--font-size-xs);
  color: var(--color-text-muted);
}

@media (max-width: 768px) {
  .logout-card {
    flex-direction: column;
    align-items: flex-start;
  }
}
</style>
