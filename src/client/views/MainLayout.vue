<template>
  <div class="main-layout" :class="{
    'sidebar-drawer': sidebarDrawer,
    'notes-workspace': isNotesWorkspace,
    'flat-list-workspace': isNotesWorkspace && settingsStore.noteListStyle === 'flat',
  }" @keydown.esc="closeSidebar">
    <div v-if="sidebarOpen && sidebarDrawer" class="sidebar-overlay" @click="closeSidebar"></div>

    <!-- Sidebar -->
    <aside class="sidebar" :class="{ open: sidebarOpen }" :inert="!sidebarOpen">
      <div class="sidebar-header">
        <div class="sidebar-brand">
          <span class="sidebar-logo-badge" aria-hidden="true">
            <NotebookPen :size="18" :stroke-width="1.75" />
          </span>
          <span class="sidebar-app-name">Simple Notes</span>
        </div>
      </div>

      <nav class="sidebar-nav">
        <router-link to="/" class="nav-item" :class="{ active: isHome }" @click="selectHome">
          <Home class="nav-icon" :size="17" :stroke-width="1.75" aria-hidden="true" />
          <span class="nav-text">首页</span>
        </router-link>

        <div class="notebooks-divider">
          <span class="notebooks-divider-label">笔记本</span>
          <div class="notebooks-divider-actions">
            <button type="button" class="nav-manage-icon" @click="openNotebookModal" title="新建笔记本" aria-label="新建笔记本">
              <Plus :size="15" :stroke-width="1.75" aria-hidden="true" />
            </button>
            <router-link to="/categories" class="nav-manage-icon" @click="closeSidebar" title="管理笔记本与分类">
              <FolderCog :size="15" :stroke-width="1.75" aria-hidden="true" />
              <span class="sr-only">管理笔记本与分类</span>
            </router-link>
          </div>
        </div>

        <div v-for="notebook in notesStore.notebooks" :key="notebook.id" class="nav-section notebook-section">
          <div class="nav-section-heading" :class="{ active: route.params.id === notebook.id && route.name === 'Notebook' }">
            <router-link
              :to="`/notebook/${notebook.id}`"
              class="nav-section-header notebook-link"
              :class="{ active: route.params.id === notebook.id && route.name === 'Notebook' }"
              @click="selectNotebook(notebook)"
            >
              <Folder class="nav-icon" :size="17" :stroke-width="1.75" aria-hidden="true" />
              <span class="nav-text">{{ notebook.name }}</span>
            </router-link>
            <button
              type="button"
              class="notebook-toggle"
              @click="toggleNotebook(notebook)"
              :aria-expanded="isNotebookExpanded(notebook)"
              :aria-label="`${isNotebookExpanded(notebook) ? '收起' : '展开'}${notebook.name}分类`"
            >
              <ChevronRight class="nav-arrow" :class="{ expanded: isNotebookExpanded(notebook) }" :size="14" :stroke-width="1.75" aria-hidden="true" />
            </button>
          </div>
          <div v-if="isNotebookExpanded(notebook)" class="nav-sub-list">
            <router-link
              v-for="cat in categoriesForNotebook(notebook.id)"
              :key="cat.id"
              :to="`/category/${cat.id}`"
              class="nav-sub-item"
              :class="{ active: route.params.id === cat.id && route.name === 'Category' }"
              @click="closeSidebar"
            >
              <span class="nav-sub-name">{{ cat.name }}</span>
              <span v-if="cat.noteCount > 0" class="nav-count tabular-nums">{{ cat.noteCount }}</span>
            </router-link>
          </div>
        </div>

        <!-- Tags Section -->
        <div class="nav-section tags-section">
          <div class="nav-section-heading">
            <button type="button" class="nav-section-header" @click="showTags = !showTags" :aria-expanded="showTags">
              <Tags class="nav-icon" :size="17" :stroke-width="1.75" aria-hidden="true" />
              <span class="nav-text">标签</span>
            </button>
            <router-link to="/tags" class="nav-manage-icon" @click="closeSidebar" title="管理标签">
              <Tag :size="15" :stroke-width="1.75" aria-hidden="true" />
              <span class="sr-only">管理标签</span>
            </router-link>
          </div>
          <div v-if="showTags" class="nav-sub-list">
            <router-link
              v-for="tag in notesStore.tags.filter(item => item.noteCount > 0)"
              :key="tag.id"
              :to="`/tag/${tag.id}`"
              class="nav-sub-item"
              :class="{ active: route.params.id === tag.id && route.name === 'Tag' }"
              @click="closeSidebar"
            >
              <span class="nav-sub-name"><span class="tag-hash">#</span>{{ tag.name }}</span>
              <span class="nav-count tabular-nums">{{ tag.noteCount }}</span>
            </router-link>
          </div>
        </div>

        <div class="nav-divider"></div>

        <router-link to="/trash" class="nav-item" :class="{ active: route.name === 'Trash' }" @click="closeSidebar">
          <Trash2 class="nav-icon" :size="17" :stroke-width="1.75" aria-hidden="true" />
          <span class="nav-text">回收站</span>
        </router-link>

        <router-link to="/settings" class="nav-item" :class="{ active: route.name === 'Settings' }" @click="closeSidebar">
          <Settings class="nav-icon" :size="17" :stroke-width="1.75" aria-hidden="true" />
          <span class="nav-text">设置</span>
        </router-link>
      </nav>

      <!-- Sidebar Footer: User info -->
      <div class="sidebar-footer">
        <router-link to="/account" class="user-info" @click="closeSidebar">
          <div class="user-avatar">{{ authStore.user?.displayName?.charAt(0) || '?' }}</div>
          <div class="user-details">
            <div class="user-name">{{ authStore.user?.displayName }}</div>
            <div class="user-role">{{ authStore.user?.role === 'admin' ? '管理员' : '用户' }}</div>
          </div>
        </router-link>
        <button v-if="authStore.isAdmin" class="btn btn-ghost btn-icon" @click="$router.push('/admin/users'); closeSidebar()" title="用户管理" aria-label="用户管理">
          <Users :size="17" :stroke-width="1.75" aria-hidden="true" />
        </button>
      </div>
    </aside>

    <!-- Main Content -->
    <main class="main-content">
      <!-- Top Bar (hidden on mobile during note editing) -->
      <header class="top-bar" :class="{ 'mobile-hidden': isMobileEditing }">
        <button class="btn btn-ghost btn-icon hamburger" @click="sidebarOpen = !sidebarOpen" aria-label="打开导航" :aria-expanded="sidebarOpen">
          <Menu :size="19" :stroke-width="1.75" aria-hidden="true" />
        </button>

        <span class="topbar-title" :class="{ 'mobile-only': !hasTopbarTitle }" :title="workspaceTitle">
          {{ workspaceTitle }}
        </span>

        <!-- Desktop: search bar -->
        <div class="search-bar desktop-only">
          <Search class="search-icon" :size="15" :stroke-width="1.75" aria-hidden="true" />
          <input
            v-model="searchQuery"
            type="search"
            placeholder="搜索笔记..."
            aria-label="搜索笔记"
            @keydown.enter="doSearch"
          />
          <button v-if="searchQuery" type="button" class="search-clear" @click="clearSearch" aria-label="清除搜索">
            <X :size="14" :stroke-width="1.75" aria-hidden="true" />
          </button>
        </div>

        <div class="topbar-actions">
          <button class="btn btn-ghost btn-icon topbar-search-btn mobile-only" @click="toggleMobileSearch()" aria-label="搜索笔记" :aria-expanded="mobileSearchOpen">
            <Search :size="19" :stroke-width="1.75" aria-hidden="true" />
          </button>
          <NoteListStyleMenu :show-list-style="isNotesWorkspace" />
          <router-link :to="newNoteTarget" class="btn btn-primary btn-sm desktop-only topbar-new-btn">
            <Plus :size="16" :stroke-width="2" aria-hidden="true" />
            新建笔记
          </router-link>
        </div>
      </header>

      <!-- Mobile search dropdown (also hidden during note editing) -->
      <div v-if="mobileSearchOpen && !isMobileEditing" class="mobile-search-bar mobile-only">
        <div class="search-bar">
          <Search class="search-icon" :size="15" :stroke-width="1.75" aria-hidden="true" />
          <input
            v-model="searchQuery"
            type="search"
            placeholder="搜索笔记..."
            aria-label="搜索笔记"
            autofocus
            @focus="anchorSearchFab"
            @pointerdown="anchorSearchFab"
            @keydown.enter="submitMobileSearch"
          />
          <button v-if="searchQuery" type="button" class="search-clear" @click="clearSearch" aria-label="清除搜索">
            <X :size="14" :stroke-width="1.75" aria-hidden="true" />
          </button>
        </div>
      </div>

      <!-- Page Content -->
      <div class="content-area" :class="{
        'editing-mode': isMobileEditing,
        'workspace-content': isNotesWorkspace,
        'flat-list-layout': isNotesWorkspace && settingsStore.noteListStyle === 'flat',
        'has-topbar-title': hasTopbarTitle,
      }">
        <router-view v-if="!restoringSidebarSelection" />
      </div>
    </main>

    <!-- FAB for mobile (only shown in note workspace list) -->
    <button
      ref="fabRef"
      type="button"
      v-show="isNotesWorkspace && !isMobileEditing"
      class="fab mobile-only"
      :class="{ 'fab-dragging': fabDragging }"
      :style="fabStyle"
      aria-label="新建笔记"
      title="新建笔记，可拖动调整位置"
      @pointerdown="startFabDrag"
      @click="handleFabClick"
    >
      <Plus :size="26" :stroke-width="2" aria-hidden="true" />
    </button>

    <div v-if="showNotebookModal" class="modal-overlay" @click.self="closeNotebookModal">
      <div ref="notebookDialogRef" class="modal-content" role="dialog" aria-modal="true" aria-labelledby="new-notebook-title" tabindex="-1">
        <div class="modal-header">
          <h2 id="new-notebook-title" class="modal-title">新建笔记本</h2>
          <button class="btn btn-ghost btn-icon" @click="closeNotebookModal" aria-label="关闭">
            <X :size="18" :stroke-width="1.75" aria-hidden="true" />
          </button>
        </div>
        <div class="form-group">
          <label class="form-label" for="sidebar-notebook-name">笔记本名称</label>
          <input id="sidebar-notebook-name" v-model="newNotebookName" class="form-input" placeholder="输入笔记本名称" @keydown.enter="createNotebook" data-autofocus />
        </div>
        <div class="modal-footer">
          <button class="btn btn-secondary" @click="closeNotebookModal">取消</button>
          <button class="btn btn-primary" @click="createNotebook" :disabled="creatingNotebook || !newNotebookName.trim()">
            {{ creatingNotebook ? '创建中...' : '创建' }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, inject, onMounted, onBeforeUnmount, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import {
  ChevronRight,
  Folder,
  FolderCog,
  Home,
  Menu,
  NotebookPen,
  Plus,
  Search,
  Settings,
  Tag,
  Tags,
  Trash2,
  Users,
  X,
} from '@lucide/vue';
import { useAuthStore } from '@/stores/auth';
import { useNotesStore, type Notebook } from '@/stores/notes';
import { useSettingsStore } from '@/stores/settings';
import { useModalFocus } from '@/composables/useModalFocus';
import NoteListStyleMenu from '@/components/NoteListStyleMenu.vue';

const route = useRoute();
const router = useRouter();
const authStore = useAuthStore();
const notesStore = useNotesStore();
const settingsStore = useSettingsStore();
const showToast = inject<(msg: string, type: string) => void>('showToast')!;

const sidebarMedia = window.matchMedia('(max-width: 1040px)');
const sidebarDrawer = ref(sidebarMedia.matches);
const sidebarOpen = ref(!sidebarDrawer.value);
const hasTopbarTitle = computed(() => sidebarDrawer.value || !sidebarOpen.value);
const showTags = ref(true);
const searchQuery = ref('');
const mobileSearchOpen = ref(false);
const showNotebookModal = ref(false);
const newNotebookName = ref('');
const creatingNotebook = ref(false);

type SidebarSelection = { name: 'Notebook' | 'Category'; id: string };
type SidebarState = { expandedNotebooks: Record<string, boolean>; selection: SidebarSelection | null };
const sidebarStorageKey = authStore.user ? `notesSidebar:${authStore.user.id}` : null;
const sidebarState = ref<SidebarState>(readSidebarState());
const restoringSidebarSelection = ref(
  route.name === 'Home' && !Object.keys(route.query).length && !route.hash && !!sidebarState.value.selection,
);

type FabPosition = { left: number; top: number };
type FabDragStart = FabPosition & { x: number; y: number; pointerId: number };
const fabRef = ref<HTMLButtonElement | null>(null);
const fabDragging = ref(false);
let savedFabPosition = readFabPosition();
const fabPosition = ref(savedFabPosition);
const searchFabAnchor = ref<{
  position: FabPosition;
  width: number;
  height: number;
  visualHeight: number;
} | null>(null);
let fabDragStart: FabDragStart | null = null;
let suppressFabClick = false;

function setNativeFabDragging(isDragging: boolean) {
  try {
    (window as any).Android?.setFabDragging(isDragging);
  } catch {
    // The Android bridge is unavailable in regular browsers.
  }
}

const isHome = computed(() => route.name === 'Home');
const isMobileEditing = computed(() => !!route.query.noteId || !!route.query.newNote);
const isNotesWorkspace = computed(() => ['Home', 'Notebook', 'Category', 'Tag', 'Search', 'Trash'].includes(String(route.name)));
const newNoteTarget = computed(() => ({
  path: route.path,
  query: { ...route.query, noteId: undefined, newNote: 'true' },
}));
const { dialogRef: notebookDialogRef } = useModalFocus(showNotebookModal, closeNotebookModal);

const workspaceTitle = computed(() => {
  const name = route.name;
  if (name === 'Trash') return '回收站';
  if (name === 'Search') return `搜索: ${route.query.q || ''}`;
  if (name === 'Settings') return '设置';
  if (name === 'Account') return '账号';
  if (name === 'AdminUsers') return '用户管理';
  if (name === 'Categories') return '笔记本与分类';
  if (name === 'Tags') return '标签管理';
  if (name === 'Category') {
    const cat = notesStore.categories.find((c: any) => c.id === route.params.id);
    return cat?.name || '分类';
  }
  if (name === 'Notebook') {
    const notebook = notesStore.notebooks.find(item => item.id === route.params.id);
    return notebook?.name || '笔记本';
  }
  if (name === 'Tag') {
    const tag = notesStore.tags.find((t: any) => t.id === route.params.id);
    return `# ${tag?.name || '标签'}`;
  }
  return '首页';
});

function closeSidebar() {
  if (sidebarDrawer.value) {
    sidebarOpen.value = false;
  }
}

function updateSidebarMode(event: MediaQueryListEvent) {
  sidebarDrawer.value = event.matches;
  sidebarOpen.value = !event.matches;
}

function selectHome() {
  closeSidebar();
  if (restoringSidebarSelection.value) {
    restoringSidebarSelection.value = false;
    sidebarState.value.selection = null;
    persistSidebarState();
  }
}

function readSidebarState(): SidebarState {
  try {
    if (sidebarStorageKey) {
      const stored = JSON.parse(localStorage.getItem(sidebarStorageKey) || 'null');
      if (stored) {
        const { expandedNotebooks, selection } = stored;
        return {
          expandedNotebooks: expandedNotebooks && typeof expandedNotebooks === 'object' ? expandedNotebooks : {},
          selection: (selection?.name === 'Notebook' || selection?.name === 'Category') &&
            typeof selection.id === 'string' ? selection : null,
        };
      }
    }
  } catch {
    // Ignore malformed or unavailable local storage.
  }
  return { expandedNotebooks: {}, selection: null };
}

function persistSidebarState() {
  try {
    if (sidebarStorageKey) localStorage.setItem(sidebarStorageKey, JSON.stringify(sidebarState.value));
  } catch {
    // Keep the sidebar usable when local storage is unavailable.
  }
}

function categoriesForNotebook(notebookId: string) {
  return notesStore.categories.filter(category => category.notebookId === notebookId);
}

function isNotebookExpanded(notebook: Notebook) {
  const expanded = sidebarState.value.expandedNotebooks[notebook.id];
  return typeof expanded === 'boolean' ? expanded : notebook.isDefault;
}

function toggleNotebook(notebook: Notebook) {
  sidebarState.value.expandedNotebooks[notebook.id] = !isNotebookExpanded(notebook);
  persistSidebarState();
}

function selectNotebook(notebook: Notebook) {
  if (!isNotebookExpanded(notebook)) toggleNotebook(notebook);
  closeSidebar();
}

function openNotebookModal() {
  newNotebookName.value = '';
  showNotebookModal.value = true;
}

function closeNotebookModal() {
  showNotebookModal.value = false;
  newNotebookName.value = '';
}

async function createNotebook() {
  const name = newNotebookName.value.trim();
  if (!name || creatingNotebook.value) return;
  creatingNotebook.value = true;
  try {
    const notebook = await notesStore.createNotebook(name);
    sidebarState.value.expandedNotebooks[notebook.id] = true;
    persistSidebarState();
    showToast('笔记本已创建', 'success');
    closeNotebookModal();
  } catch (e: any) {
    showToast(e.response?.data?.error || '创建笔记本失败', 'error');
  } finally {
    creatingNotebook.value = false;
  }
}

function doSearch() {
  const query = searchQuery.value.trim();
  return query
    ? router.push({ name: 'Search', query: { q: query } })
    : router.push({ name: 'Home' });
}

async function submitMobileSearch() {
  await doSearch();
  toggleMobileSearch(false);
}

function toggleMobileSearch(open = !mobileSearchOpen.value) {
  if (open) anchorSearchFab();
  mobileSearchOpen.value = open;
  if (!open) updateFabPosition();
}

function anchorSearchFab() {
  const element = getFabElement();
  if (searchFabAnchor.value || !element?.offsetWidth) return;
  searchFabAnchor.value = {
    position: { left: element.offsetLeft, top: element.offsetTop },
    width: window.innerWidth,
    height: window.innerHeight,
    visualHeight: window.visualViewport?.height ?? window.innerHeight,
  };
}

function clearSearch() {
  searchQuery.value = '';
  if (route.name === 'Search') void router.push({ name: 'Home' });
}

function onResize() {
  updateFabPosition();
}

function updateFabPosition() {
  const anchor = searchFabAnchor.value;
  if (anchor && anchor.width === window.innerWidth) {
    const visualHeight = window.visualViewport?.height ?? window.innerHeight;
    if (mobileSearchOpen.value || window.innerHeight < anchor.height || visualHeight < anchor.visualHeight) return;
  }
  searchFabAnchor.value = null;
  if (!fabDragging.value) fabPosition.value = savedFabPosition && clampFabPosition(savedFabPosition);
}

function readFabPosition(): FabPosition | null {
  try {
    const stored = JSON.parse(localStorage.getItem('notesFabPosition') || 'null');
    if (stored && Number.isFinite(stored.left) && Number.isFinite(stored.top)) {
      return { left: stored.left, top: stored.top };
    }
  } catch {
    // Ignore malformed or unavailable local storage.
  }
  return null;
}

function persistFabPosition(position: FabPosition) {
  try {
    localStorage.setItem('notesFabPosition', JSON.stringify(position));
  } catch {
    // Ignore unavailable local storage.
  }
}

function clampFabPosition(position: FabPosition): FabPosition {
  const element = getFabElement();
  const width = element?.offsetWidth || 54;
  const height = element?.offsetHeight || 54;
  const viewport = window.visualViewport;
  const viewportLeft = viewport?.offsetLeft || 0;
  const viewportTop = viewport?.offsetTop || 0;
  const viewportWidth = viewport?.width || window.innerWidth;
  const viewportHeight = viewport?.height || window.innerHeight;
  const safeAreaBottom = element
    ? parseFloat(getComputedStyle(element).getPropertyValue('--fab-safe-area-bottom')) || 0
    : 0;
  return {
    left: Math.min(
      Math.max(viewportLeft + 8, position.left),
      Math.max(viewportLeft + 8, viewportLeft + viewportWidth - width - 8),
    ),
    top: Math.min(
      Math.max(viewportTop + 8, position.top),
      Math.max(viewportTop + 8, viewportTop + viewportHeight - height - safeAreaBottom - 8),
    ),
  };
}

function getFabElement(): HTMLButtonElement | null {
  return fabRef.value;
}

const fabStyle = computed(() => {
  const position = fabPosition.value ?? searchFabAnchor.value?.position;
  if (!position) return undefined;
  return {
    left: `${position.left}px`,
    top: `${position.top}px`,
    right: 'auto',
    bottom: 'auto',
  };
});

function startFabDrag(event: PointerEvent) {
  if (event.pointerType === 'mouse' && event.button !== 0) return;
  const element = getFabElement();
  const rect = element?.getBoundingClientRect();
  if (!rect) return;
  fabDragStart = {
    x: event.clientX,
    y: event.clientY,
    left: rect.left,
    top: rect.top,
    pointerId: event.pointerId,
  };
  fabDragging.value = false;
  suppressFabClick = false;
  setNativeFabDragging(true);
  window.addEventListener('pointermove', moveFabDrag, { passive: false });
  window.addEventListener('pointerup', endFabDrag);
  window.addEventListener('pointercancel', endFabDrag);
  try {
    element?.setPointerCapture(event.pointerId);
  } catch {
    // Window-level listeners still keep the drag active if capture is unavailable.
  }
}

function moveFabDrag(event: PointerEvent) {
  if (!fabDragStart || event.pointerId !== fabDragStart.pointerId) return;
  const deltaX = event.clientX - fabDragStart.x;
  const deltaY = event.clientY - fabDragStart.y;
  if (!fabDragging.value && Math.hypot(deltaX, deltaY) < 3) return;

  fabDragging.value = true;
  suppressFabClick = true;
  event.preventDefault();
  fabPosition.value = clampFabPosition({
    left: fabDragStart.left + deltaX,
    top: fabDragStart.top + deltaY,
  });
}

function endFabDrag(event: PointerEvent) {
  if (!fabDragStart || event.pointerId !== fabDragStart.pointerId) return;
  const element = getFabElement();
  if (element?.hasPointerCapture(event.pointerId)) {
    element.releasePointerCapture(event.pointerId);
  }
  if (fabDragging.value && fabPosition.value) {
    savedFabPosition = fabPosition.value;
    persistFabPosition(savedFabPosition);
  }
  setNativeFabDragging(false);
  fabDragStart = null;
  fabDragging.value = false;
  removeFabDragListeners();
}

function handleFabClick(event: MouseEvent) {
  if (suppressFabClick) {
    event.preventDefault();
    event.stopPropagation();
    suppressFabClick = false;
    return;
  }
  void router.push(newNoteTarget.value);
}

function removeFabDragListeners() {
  window.removeEventListener('pointermove', moveFabDrag);
  window.removeEventListener('pointerup', endFabDrag);
  window.removeEventListener('pointercancel', endFabDrag);
}

onMounted(async () => {
  sidebarMedia.addEventListener('change', updateSidebarMode);
  window.addEventListener('resize', onResize);
  window.visualViewport?.addEventListener('resize', onResize);
  updateFabPosition();
  const notebooks = notesStore.fetchNotebooks();
  const categories = notesStore.fetchCategories();
  const selection = sidebarState.value.selection;
  if (restoringSidebarSelection.value && selection) {
    void restoreSidebarSelection(selection, selection.name === 'Notebook' ? notebooks : categories);
  }
  await Promise.all([
    notebooks,
    categories,
    notesStore.fetchTags(),
    settingsStore.fetchSettings(),
  ]);
});

async function restoreSidebarSelection(selection: SidebarSelection, load: Promise<void>) {
  try {
    const loaded = await load.then(() => true, () => false);
    if (!loaded || !restoringSidebarSelection.value) return;
    const items = selection.name === 'Notebook' ? notesStore.notebooks : notesStore.categories;
    if (items.some(item => item.id === selection.id)) {
      await router.replace({ name: selection.name, params: { id: selection.id } });
    } else {
      sidebarState.value.selection = null;
      persistSidebarState();
    }
  } finally {
    restoringSidebarSelection.value = false;
  }
}

onBeforeUnmount(() => {
  restoringSidebarSelection.value = false;
  sidebarMedia.removeEventListener('change', updateSidebarMode);
  window.removeEventListener('resize', onResize);
  window.visualViewport?.removeEventListener('resize', onResize);
  setNativeFabDragging(false);
  removeFabDragListeners();
});

watch(isMobileEditing, (editing) => {
  if (editing && mobileSearchOpen.value) {
    toggleMobileSearch(false);
  }
});

watch(
  () => route.fullPath,
  (_path, previousPath) => {
    if (restoringSidebarSelection.value && previousPath === undefined) return;
    restoringSidebarSelection.value = false;
    if (route.name === 'Login') return;
    const id = route.params.id;
    sidebarState.value.selection = (route.name === 'Notebook' || route.name === 'Category') &&
      typeof id === 'string' ? { name: route.name, id } : null;
    persistSidebarState();
  },
  { immediate: true },
);

watch(
  () => [route.name, route.query.q],
  () => {
    searchQuery.value = route.name === 'Search' ? String(route.query.q || '') : '';
  },
  { immediate: true },
);
</script>

<style scoped>
.main-layout {
  display: flex;
  height: 100%;
  overflow: hidden;
}

/* Sidebar */
.sidebar {
  width: var(--sidebar-width);
  min-width: var(--sidebar-width);
  height: 100%;
  background: var(--color-bg-sidebar);
  border-right: 1px solid var(--color-border-light);
  display: flex;
  flex-direction: column;
  transition: transform var(--transition-slow), margin-left var(--transition-slow);
  z-index: 200;
  overflow: hidden;
}

.sidebar-header {
  flex-shrink: 0;
  height: var(--topbar-height);
  min-height: var(--topbar-height);
  padding: 0 var(--spacing-md);
  border-bottom: 1px solid var(--color-border-light);
  display: flex;
  align-items: center;
}

.sidebar-brand {
  display: flex;
  align-items: center;
  gap: 10px;
}

.sidebar-logo-badge {
  width: 30px;
  height: 30px;
  border-radius: var(--radius-sm);
  background: var(--color-accent-light);
  color: var(--color-accent);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.sidebar-app-name {
  font-size: var(--font-size-md);
  font-weight: 700;
  letter-spacing: -0.01em;
  color: var(--color-text-primary);
}

.sidebar-nav {
  --sidebar-trail-inset: 2px;
  --sidebar-trail-size: 28px;
  --sidebar-trail-height: 28px;
  flex: 1;
  min-height: 0;
  padding: 12px 8px;
  overflow-y: auto;
}

.nav-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px;
  border-radius: var(--radius-sm);
  color: var(--color-text-sidebar);
  font-size: var(--font-size-sm);
  transition: background-color var(--transition-fast), color var(--transition-fast);
  margin-bottom: 2px;
  text-decoration: none;
}

.nav-item:hover:not(.active) {
  background: var(--color-bg-hover);
  color: var(--color-text-primary);
}

.nav-item.active {
  background: var(--color-accent-light);
  color: var(--color-text-sidebar-active);
  font-weight: 500;
}

.nav-icon {
  flex-shrink: 0;
  opacity: 0.85;
}

.nav-item.active .nav-icon,
.nav-section-heading.active .nav-icon {
  opacity: 1;
}

.nav-text {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.nav-section {
  margin-bottom: 2px;
}

.notebooks-divider {
  margin: 14px 0 4px;
  padding: 0 var(--sidebar-trail-inset) 0 8px;
  min-height: 28px;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.notebooks-divider-label {
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.05em;
  color: var(--color-text-muted);
}

.notebooks-divider-actions {
  display: flex;
  align-items: center;
  gap: 2px;
}

.nav-section-heading {
  display: flex;
  align-items: center;
  border-radius: var(--radius-sm);
  transition: background-color var(--transition-fast), color var(--transition-fast);
}

.nav-section-heading:hover {
  background: var(--color-bg-hover);
}

.nav-section-heading.active {
  background: var(--color-accent-light);
  color: var(--color-text-sidebar-active);
}

.nav-section-header {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 6px 8px 8px;
  border: 0;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--color-text-sidebar);
  font-size: var(--font-size-sm);
  font-family: var(--font-family);
  cursor: pointer;
  transition: color var(--transition-fast);
  text-align: left;
  text-decoration: none;
}

.nav-section-header:hover {
  color: var(--color-text-primary);
}

.nav-section-heading.active .notebook-link {
  color: var(--color-text-sidebar-active);
  font-weight: 500;
}

.notebook-toggle {
  flex: 0 0 var(--sidebar-trail-size);
  width: var(--sidebar-trail-size);
  height: var(--sidebar-trail-height);
  margin-right: var(--sidebar-trail-inset);
  padding: 0;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--color-text-muted);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: color var(--transition-fast), background-color var(--transition-fast);
}

.notebook-toggle:hover {
  color: var(--color-text-primary);
}

.nav-arrow {
  transition: transform var(--transition-fast);
}

.nav-arrow.expanded {
  transform: rotate(90deg);
}

.nav-manage-icon {
  flex: 0 0 var(--sidebar-trail-size);
  width: var(--sidebar-trail-size);
  height: var(--sidebar-trail-height);
  border: 0;
  padding: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--color-text-muted);
  font: inherit;
  text-decoration: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: background-color var(--transition-fast), color var(--transition-fast);
}

.nav-manage-icon:hover {
  background: var(--color-bg-hover);
  color: var(--color-text-primary);
}

.tags-section {
  margin-top: 10px;
}

.tags-section .nav-manage-icon {
  margin-right: var(--sidebar-trail-inset);
}

.nav-sub-list {
  display: flex;
  flex-direction: column;
  gap: 1px;
  margin: 2px 0 6px;
}

.nav-sub-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px var(--sidebar-trail-inset) 6px 35px;
  border-radius: var(--radius-sm);
  color: var(--color-text-sidebar);
  font-size: var(--font-size-xs);
  transition: background-color var(--transition-fast), color var(--transition-fast);
  text-decoration: none;
}

.nav-sub-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tag-hash {
  color: var(--color-text-muted);
  margin-right: 3px;
}

.nav-sub-item:hover:not(.active) {
  background: var(--color-bg-hover);
  color: var(--color-text-primary);
}

.nav-sub-item.active {
  background: var(--color-accent-light);
  color: var(--color-text-sidebar-active);
  font-weight: 500;
}

.nav-sub-item.active .tag-hash {
  color: var(--color-text-sidebar-active);
}

.nav-count {
  min-width: var(--sidebar-trail-size);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
  line-height: 1;
  color: var(--color-text-muted);
  padding: 0;
  flex-shrink: 0;
}

.nav-sub-item.active .nav-count {
  color: var(--color-text-sidebar-active);
}

.nav-divider {
  height: 1px;
  background: var(--color-border-light);
  margin: 12px 8px;
}

/* Sidebar Footer */
.sidebar-footer {
  flex-shrink: 0;
  padding: 10px 6px 10px 8px;
  padding-bottom: max(10px, env(safe-area-inset-bottom, 0px));
  border-top: 1px solid var(--color-border-light);
  display: flex;
  align-items: center;
  gap: 6px;
}

.user-info {
  display: flex;
  align-items: center;
  gap: 10px;
  flex: 1;
  min-width: 0;
  text-decoration: none;
  padding: 6px 8px;
  border-radius: var(--radius-sm);
  transition: background-color var(--transition-fast);
}

.user-info:hover {
  background: var(--color-bg-hover);
}

.user-avatar {
  width: 32px;
  height: 32px;
  border-radius: var(--radius-full);
  background: var(--color-accent);
  color: var(--color-on-accent);
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 600;
  font-size: var(--font-size-xs);
  flex-shrink: 0;
}

.user-details {
  flex: 1;
  min-width: 0;
}

.user-name {
  color: var(--color-text-primary);
  font-size: var(--font-size-sm);
  font-weight: 500;
  line-height: 1.3;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.user-role {
  color: var(--color-text-muted);
  font-size: 11px;
  line-height: 1.3;
}

/* Main Content */
.main-content {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  min-width: 0;
}

.top-bar {
  flex-shrink: 0;
  height: var(--topbar-height);
  min-height: var(--topbar-height);
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 0 var(--spacing-md);
  background: var(--color-bg-secondary);
  border-bottom: 1px solid var(--color-border-light);
}

.hamburger {
  flex-shrink: 0;
}

.topbar-title {
  min-width: 0;
  max-width: min(24vw, 15rem);
  color: var(--color-text-primary);
  font-size: var(--font-size-md);
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.top-bar .search-bar {
  min-width: 0;
}

.topbar-actions {
  margin-inline-start: auto;
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.topbar-new-btn {
  height: 36px;
  padding: 0 14px;
  font-size: var(--font-size-sm);
}

.content-area {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: var(--spacing-lg);
}

.sidebar-overlay {
  position: fixed;
  inset: 0;
  background: var(--color-bg-modal);
  backdrop-filter: blur(2px);
  -webkit-backdrop-filter: blur(2px);
  z-index: 150;
}

.main-layout:not(.sidebar-drawer) .sidebar:not(.open) {
  margin-left: calc(-1 * var(--sidebar-width));
}

.sidebar-drawer .sidebar {
  position: fixed;
  inset: 0 auto 0 0;
  transform: translateX(-100%);
  box-shadow: 0 0 36px var(--color-shadow-lg);
}

.sidebar-drawer .sidebar.open {
  transform: translateX(0);
}

/* Responsive */
@media (min-width: 769px) {
  .content-area.workspace-content {
    padding: 0;
    overflow: hidden;
  }
}

@media (max-width: 768px) {
  .sidebar-nav {
    --sidebar-trail-inset: 0px;
    --sidebar-trail-size: 36px;
    --sidebar-trail-height: 44px;
  }

  .nav-item,
  .nav-section-header,
  .nav-sub-item {
    min-height: 44px;
  }

  .notebooks-divider {
    min-height: 44px;
  }

  .sidebar-footer {
    padding-inline: 8px 4px;
  }

  .content-area {
    padding: var(--spacing-md);
    padding-bottom: calc(var(--spacing-lg) + env(safe-area-inset-bottom, 0px));
    background: var(--color-bg-primary);
    display: flex;
    flex-direction: column;
  }

  .content-area.workspace-content {
    padding: 0;
    min-height: 0;
    overflow: hidden;
  }

  .content-area.editing-mode {
    padding: 0;
    background: var(--color-bg-secondary);
  }

  .mobile-hidden {
    display: none !important;
  }

  .top-bar {
    gap: 8px;
    padding: 0 10px;
  }

  .topbar-actions {
    gap: 2px;
  }

  .topbar-title {
    flex: 1;
    max-width: none;
    font-size: var(--font-size-md);
    font-weight: 700;
  }

  .hamburger,
  .topbar-search-btn {
    min-width: 44px;
    min-height: 44px;
  }

  .mobile-search-bar {
    flex-shrink: 0;
    padding: 8px 10px 10px;
    background: var(--color-bg-secondary);
    border-bottom: 1px solid var(--color-border-light);
  }

  .mobile-search-bar .search-bar {
    max-width: 100%;
  }
}

@media (min-width: 769px) {
  .mobile-only {
    display: none !important;
  }
}
</style>
