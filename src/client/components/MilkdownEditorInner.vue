<script setup lang="ts">
import { Milkdown, useEditor } from '@milkdown/vue';
import { Crepe, CrepeFeature } from '@milkdown/crepe';
import { commandsCtx, editorViewCtx } from '@milkdown/core';
import { callCommand, insert, $prose } from '@milkdown/utils';
import { Plugin, PluginKey, type EditorState } from '@milkdown/prose/state';
import { wrapInList } from '@milkdown/prose/schema-list';
import {
  toggleStrongCommand,
  toggleEmphasisCommand,
  wrapInHeadingCommand,
  bulletListSchema,
  orderedListSchema,
  liftListItemCommand,
} from '@milkdown/preset-commonmark';
import { toggleStrikethroughCommand } from '@milkdown/preset-gfm';
import {
  Bold,
  Ellipsis,
  Heading2,
  Heading3,
  ImagePlus,
  Italic,
  List,
  ListChecks,
  ListOrdered,
  Paperclip,
  Strikethrough,
} from '@lucide/vue';

import '@milkdown/crepe/theme/common/style.css';
import '@milkdown/crepe/theme/frame.css';

import { reactive, ref, shallowRef } from 'vue';

const showFolded = ref(false);

const activeFormats = reactive({
  bold: false,
  italic: false,
  strike: false,
  bullet: false,
  ordered: false,
  task: false,
  h2: false,
  h3: false,
});

const props = defineProps<{
  defaultValue: string;
  readOnly?: boolean;
  onChange?: (markdown: string) => void;
  imageUpload?: (file: File) => Promise<string>;
  fileUpload?: (file: File) => Promise<{ url: string; originalName: string; isImage: boolean }>;
}>();

const crepeRef = shallowRef<Crepe>();
let lastReportedMarkdown: string | null = null;
let userInteracted = false;

function hasMarkActive(state: EditorState, markNames: string[]): boolean {
  const { from, to, empty, $from } = state.selection;
  if (empty) {
    const marks = state.storedMarks || $from.marks();
    return marks.some(mark => markNames.includes(mark.type.name));
  }
  for (const name of markNames) {
    const markType = state.schema.marks[name];
    if (markType && state.doc.rangeHasMark(from, to, markType)) {
      return true;
    }
  }
  return false;
}

function updateActiveFormats(state: EditorState) {
  activeFormats.bold = hasMarkActive(state, ['strong']);
  activeFormats.italic = hasMarkActive(state, ['emphasis']);
  activeFormats.strike = hasMarkActive(state, ['strike_through', 'strikethrough']);

  let headingLevel = 0;
  let listType: 'bullet' | 'ordered' | 'task' | null = null;
  const { $from } = state.selection;

  for (let d = $from.depth; d > 0; d--) {
    const node = $from.node(d);
    if (!headingLevel && node.type.name === 'heading') {
      headingLevel = Number(node.attrs.level || 0);
    }
    if (!listType) {
      if (node.type.name === 'bullet_list') {
        let isTask = false;
        for (let c = $from.depth; c > d; c--) {
          const child = $from.node(c);
          if (child.type.name === 'list_item' && child.attrs.checked != null) {
            isTask = true;
            break;
          }
        }
        listType = isTask ? 'task' : 'bullet';
      } else if (node.type.name === 'ordered_list') {
        listType = 'ordered';
      }
    }
  }

  activeFormats.h2 = headingLevel === 2;
  activeFormats.h3 = headingLevel === 3;
  activeFormats.bullet = listType === 'bullet';
  activeFormats.ordered = listType === 'ordered';
  activeFormats.task = listType === 'task';
}

useEditor((root) => {
  const crepe = new Crepe({
    root,
    defaultValue: props.defaultValue,
    features: {
      [CrepeFeature.CodeMirror]: false,
      [CrepeFeature.Table]: false,
      [CrepeFeature.Latex]: false,
      [CrepeFeature.Toolbar]: false,
    },
    featureConfigs: {
      [CrepeFeature.Placeholder]: {
        text: '首个非空行将作为标题，开始写点什么…',
        mode: 'doc',
      },
      [CrepeFeature.ImageBlock]: {
        onUpload: !props.readOnly && props.imageUpload
          ? async (file: File) => {
              const url = await props.imageUpload!(file);
              return url;
            }
          : undefined,
      },
    },
  });

  crepeRef.value = crepe;
  if (props.readOnly) return crepe.setReadonly(true);

  // Add markdown change listener
  crepe.on((api: any) => {
    api.mounted(() => {
      lastReportedMarkdown = crepe.getMarkdown();
    });
    api.markdownUpdated((_ctx: any, markdown: string) => {
      lastReportedMarkdown = markdown;
      if (userInteracted) props.onChange?.(markdown);
    });
    api.blur(() => {
      const markdown = crepe.getMarkdown();
      if (userInteracted && lastReportedMarkdown !== null && markdown !== lastReportedMarkdown) {
        lastReportedMarkdown = markdown;
        props.onChange?.(markdown);
      }
      userInteracted = false;
    });
  });

  // Register clipboard paste handler & interaction guard
  const pasteUploadPlugin = $prose(() => new Plugin({
    key: new PluginKey('clipboard-image-paste'),
    props: {
      handleDOMEvents: {
        beforeinput() {
          userInteracted = true;
          return false;
        },
        click() {
          userInteracted = true;
          return false;
        },
        drop() {
          userInteracted = true;
          return false;
        },
      },
      handlePaste(_view, event) {
        userInteracted = true;
        const clipboardData = event.clipboardData;
        if (!clipboardData) return false;

        const items = Array.from(clipboardData.items);
        const imageItem = items.find(item => item.type.startsWith('image/'));
        if (!imageItem) return false;

        const file = imageItem.getAsFile();
        if (!file) return false;

        event.preventDefault();

        (async () => {
          try {
            if (props.fileUpload) {
              const result = await props.fileUpload(file);
              insertMarkdown(`![${result.originalName}](${result.url})`);
            } else if (props.imageUpload) {
              const url = await props.imageUpload(file);
              insertMarkdown(`![${file.name}](${url})`);
            }
          } catch {
            // Upload failed, error already shown by the upload handler
          }
        })();

        return true;
      },
    },
  }));

  // Track active formatting state for toolbar highlight
  const activeFormatPlugin = $prose(() => new Plugin({
    key: new PluginKey('toolbar-active-state'),
    view(editorView) {
      updateActiveFormats(editorView.state);
      return {
        update(view) {
          updateActiveFormats(view.state);
        },
      };
    },
  }));

  crepe.editor.use(pasteUploadPlugin);
  crepe.editor.use(activeFormatPlugin);

  return crepe;
});

function execCommand(command: any, payload?: any) {
  const editorObj = crepeRef.value as any;
  if (!editorObj) return;
  const actionRunner = editorObj.action ? editorObj : editorObj.editor;
  if (actionRunner && actionRunner.action) {
    userInteracted = true;
    actionRunner.action(callCommand(command, payload));
  }
}

function toggleList(type: 'bullet' | 'ordered' | 'task') {
  const editorObj = crepeRef.value as any;
  if (!editorObj) return;
  const actionRunner = editorObj.action ? editorObj : editorObj.editor;
  if (actionRunner && actionRunner.action) {
    userInteracted = true;
    actionRunner.action((ctx: any) => {
      const commands = ctx.get(commandsCtx);
      const view = ctx.get(editorViewCtx);
      const { state } = view;
      const { $from } = state.selection;

      let currentType: 'bullet' | 'ordered' | 'task' | null = null;
      for (let d = $from.depth; d > 0; d--) {
        const node = $from.node(d);
        if (node.type.name === 'bullet_list') {
          let isTask = false;
          for (let c = $from.depth; c > d; c--) {
            const childNode = $from.node(c);
            if (childNode.type.name === 'list_item' && childNode.attrs.checked != null) {
              isTask = true;
              break;
            }
          }
          currentType = isTask ? 'task' : 'bullet';
          break;
        } else if (node.type.name === 'ordered_list') {
          currentType = 'ordered';
          break;
        }
      }

      if (currentType === type) {
        commands.call(liftListItemCommand.key);
      } else {
        if (currentType !== null) {
          commands.call(liftListItemCommand.key);
        }

        const listType = type === 'ordered'
          ? orderedListSchema.type(ctx)
          : bulletListSchema.type(ctx);
        const wrapped = wrapInList(listType)(view.state, view.dispatch);

        if (wrapped && type === 'task') {
          const nextState = view.state;
          const transaction = nextState.tr;
          const { from, to } = nextState.selection;

          nextState.doc.descendants((node: any, pos: number) => {
            const overlapsSelection = pos < to && pos + node.nodeSize > from;
            if (node.type.name === 'list_item' && overlapsSelection) {
              transaction.setNodeMarkup(pos, undefined, {
                ...node.attrs,
                checked: false,
              });
            }
          });

          if (transaction.docChanged) view.dispatch(transaction);
        }
      }
    });
  }
}

// --- File upload handlers ---
const imageInputRef = shallowRef<HTMLInputElement>();
const fileInputRef = shallowRef<HTMLInputElement>();

function triggerImagePick() {
  userInteracted = true;
  imageInputRef.value?.click();
}

function triggerFilePick() {
  userInteracted = true;
  fileInputRef.value?.click();
}

function insertMarkdown(md: string) {
  const editorObj = crepeRef.value as any;
  if (!editorObj) return;
  const actionRunner = editorObj.action ? editorObj : editorObj.editor;
  if (actionRunner && actionRunner.action) {
    userInteracted = true;
    actionRunner.action(insert(md));
  }
}

async function onImageFilePicked(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  input.value = '';

  if (props.fileUpload) {
    try {
      const result = await props.fileUpload(file);
      insertMarkdown(`![${result.originalName}](${result.url})`);
    } catch {}
  } else if (props.imageUpload) {
    try {
      const url = await props.imageUpload(file);
      insertMarkdown(`![${file.name}](${url})`);
    } catch {}
  }
}

async function onFilePicked(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  input.value = '';

  if (props.fileUpload) {
    try {
      const result = await props.fileUpload(file);
      if (result.isImage) {
        insertMarkdown(`![${result.originalName}](${result.url})`);
      } else {
        insertMarkdown(`[📎 ${result.originalName}](${result.url}?download=1)`);
      }
    } catch {}
  }
}

function getMarkdown() {
  return crepeRef.value?.getMarkdown() ?? props.defaultValue;
}

defineExpose({ getMarkdown });
</script>

<template>
  <div class="custom-editor-wrapper">
    <!-- Static Toolbar -->
    <div v-if="!readOnly" class="editor-toolbar" role="toolbar" aria-label="编辑工具栏">
      <button
        type="button"
        class="toolbar-btn tb-bold"
        :class="{ active: activeFormats.bold }"
        :aria-pressed="activeFormats.bold"
        @mousedown.prevent="execCommand(toggleStrongCommand.key)"
        @keydown.enter.space.prevent="execCommand(toggleStrongCommand.key)"
        title="加粗 (Ctrl+B)"
        aria-label="加粗"
      >
        <Bold :size="16" :stroke-width="1.9" aria-hidden="true" />
      </button>
      <div class="toolbar-divider tb-div-1"></div>
      <button
        type="button"
        class="toolbar-btn tb-bullet"
        :class="{ active: activeFormats.bullet }"
        :aria-pressed="activeFormats.bullet"
        @mousedown.prevent="toggleList('bullet')"
        @keydown.enter.space.prevent="toggleList('bullet')"
        title="无序列表"
        aria-label="无序列表"
      >
        <List :size="16" :stroke-width="1.75" aria-hidden="true" />
      </button>
      <button
        type="button"
        class="toolbar-btn tb-ordered"
        :class="{ active: activeFormats.ordered }"
        :aria-pressed="activeFormats.ordered"
        @mousedown.prevent="toggleList('ordered')"
        @keydown.enter.space.prevent="toggleList('ordered')"
        title="有序列表"
        aria-label="有序列表"
      >
        <ListOrdered :size="16" :stroke-width="1.75" aria-hidden="true" />
      </button>
      <button
        type="button"
        class="toolbar-btn tb-task"
        :class="{ active: activeFormats.task }"
        :aria-pressed="activeFormats.task"
        @mousedown.prevent="toggleList('task')"
        @keydown.enter.space.prevent="toggleList('task')"
        title="待办清单"
        aria-label="待办清单"
      >
        <ListChecks :size="16" :stroke-width="1.75" aria-hidden="true" />
      </button>
      <div class="toolbar-divider tb-div-2"></div>
      <button
        type="button"
        class="toolbar-btn tb-image"
        @mousedown.prevent="triggerImagePick()"
        @keydown.enter.space.prevent="triggerImagePick()"
        title="插入图片"
        aria-label="插入图片"
      >
        <ImagePlus :size="16" :stroke-width="1.75" aria-hidden="true" />
      </button>
      <button
        type="button"
        class="toolbar-btn mobile-more-btn"
        :class="{ active: showFolded }"
        @mousedown.prevent="showFolded = !showFolded"
        @keydown.enter.space.prevent="showFolded = !showFolded"
        title="更多选项"
        aria-label="更多选项"
        :aria-expanded="showFolded"
      >
        <Ellipsis :size="18" :stroke-width="1.75" aria-hidden="true" />
      </button>
      <div class="toolbar-more" :class="{ 'is-open': showFolded }">
        <button
          type="button"
          class="toolbar-btn tb-italic"
          :class="{ active: activeFormats.italic }"
          :aria-pressed="activeFormats.italic"
          @mousedown.prevent="execCommand(toggleEmphasisCommand.key)"
          @keydown.enter.space.prevent="execCommand(toggleEmphasisCommand.key)"
          title="斜体 (Ctrl+I)"
          aria-label="斜体"
        >
          <Italic :size="16" :stroke-width="1.75" aria-hidden="true" />
        </button>
        <button
          type="button"
          class="toolbar-btn tb-strike"
          :class="{ active: activeFormats.strike }"
          :aria-pressed="activeFormats.strike"
          @mousedown.prevent="execCommand(toggleStrikethroughCommand.key)"
          @keydown.enter.space.prevent="execCommand(toggleStrikethroughCommand.key)"
          title="删除线"
          aria-label="删除线"
        >
          <Strikethrough :size="16" :stroke-width="1.75" aria-hidden="true" />
        </button>
        <button
          type="button"
          class="toolbar-btn tb-h2"
          :class="{ active: activeFormats.h2 }"
          :aria-pressed="activeFormats.h2"
          @mousedown.prevent="execCommand(wrapInHeadingCommand.key, 2)"
          @keydown.enter.space.prevent="execCommand(wrapInHeadingCommand.key, 2)"
          title="标题 (H2)"
          aria-label="二级标题"
        >
          <Heading2 :size="16" :stroke-width="1.75" aria-hidden="true" />
        </button>
        <button
          type="button"
          class="toolbar-btn tb-h3"
          :class="{ active: activeFormats.h3 }"
          :aria-pressed="activeFormats.h3"
          @mousedown.prevent="execCommand(wrapInHeadingCommand.key, 3)"
          @keydown.enter.space.prevent="execCommand(wrapInHeadingCommand.key, 3)"
          title="标题 (H3)"
          aria-label="三级标题"
        >
          <Heading3 :size="16" :stroke-width="1.75" aria-hidden="true" />
        </button>
        <div class="toolbar-divider tb-div-3"></div>
        <button
          type="button"
          class="toolbar-btn tb-file"
          @mousedown.prevent="triggerFilePick()"
          @keydown.enter.space.prevent="triggerFilePick()"
          title="上传附件"
          aria-label="上传附件"
        >
          <Paperclip :size="16" :stroke-width="1.75" aria-hidden="true" />
        </button>
      </div>
    </div>

    <!-- Hidden file inputs -->
    <template v-if="!readOnly">
      <input ref="imageInputRef" type="file" accept="image/*" style="display:none" @change="onImageFilePicked" />
      <input ref="fileInputRef" type="file" style="display:none" @change="onFilePicked" />
    </template>

    <!-- Milkdown Editor -->
    <div class="editor-content-area">
      <Milkdown />
    </div>
  </div>
</template>

<style>
.custom-editor-wrapper {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  border: none;
  border-radius: 0;
  overflow: hidden;
  background: var(--color-bg-secondary);
}

.editor-toolbar {
  display: flex;
  align-items: center;
  padding: 5px 16px;
  gap: 2px;
  border-bottom: 1px solid var(--color-border-light);
  background: var(--color-bg-secondary);
  flex-wrap: wrap;
  flex-shrink: 0;
}

.toolbar-btn {
  width: 32px;
  height: 32px;
  padding: 0;
  border: none;
  background: transparent;
  color: var(--color-text-secondary);
  border-radius: 6px;
  cursor: pointer;
  transition: background-color var(--transition-fast), color var(--transition-fast);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.toolbar-btn:hover {
  background: var(--color-bg-hover);
  color: var(--color-text-primary);
}

.toolbar-btn.active {
  background: var(--color-accent-light);
  color: var(--color-accent);
}

.toolbar-divider {
  width: 1px;
  height: 16px;
  background: var(--color-border-light);
  margin: 0 6px;
}

.editor-content-area {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  position: relative;
  background: var(--color-bg-secondary);
}

/* Complete Milkdown Crepe theme alignment (higher specificity than frame.css) */
.custom-editor-wrapper .milkdown {
  --crepe-color-background: var(--color-bg-secondary);
  --crepe-color-on-background: var(--color-text-primary);
  --crepe-color-surface: var(--color-bg-primary);
  --crepe-color-surface-low: var(--color-bg-primary);
  --crepe-color-on-surface: var(--color-text-primary);
  --crepe-color-on-surface-variant: var(--color-text-secondary);
  --crepe-color-outline: var(--color-border);
  --crepe-color-primary: var(--color-accent);
  --crepe-color-secondary: var(--color-accent-light);
  --crepe-color-on-secondary: var(--color-accent);
  --crepe-color-inverse: var(--color-text-primary);
  --crepe-color-on-inverse: var(--color-bg-secondary);
  --crepe-color-inline-code: var(--color-accent);
  --crepe-color-error: var(--color-danger);
  --crepe-color-hover: var(--color-bg-hover);
  --crepe-color-selected: var(--color-accent-light);
  --crepe-color-inline-area: var(--color-bg-input);
  --crepe-shadow-1: 0 2px 8px var(--color-shadow);
  --crepe-shadow-2: 0 8px 24px var(--color-shadow-lg);
  --crepe-font-default: var(--font-family);
  --crepe-font-title: var(--font-family);
  --crepe-font-code: var(--font-mono);
}

[data-theme="dark"] .custom-editor-wrapper .milkdown {
  --crepe-color-selected: rgba(116, 194, 196, 0.22);
}

.custom-editor-wrapper .milkdown .editor {
  min-height: 100%;
  font-family: var(--font-family);
  color: var(--color-text-primary);
  line-height: 1.8;
}

.custom-editor-wrapper .milkdown .editor:focus {
  outline: none;
}

.custom-editor-wrapper .milkdown .ProseMirror {
  max-width: 740px;
  margin: 0 auto;
  min-height: 360px;
  padding: 28px 36px 96px;
  color: var(--color-text-primary);
  font-size: var(--font-size-base);
  line-height: 1.8;
}

.custom-editor-wrapper .milkdown .ProseMirror:focus {
  outline: none;
}

.custom-editor-wrapper .milkdown .ProseMirror [data-placeholder]::before,
.custom-editor-wrapper .milkdown .ProseMirror .crepe-placeholder::before {
  color: var(--color-text-muted);
}

.custom-editor-wrapper .milkdown .ProseMirror h1 {
  font-size: 1.75rem;
  font-weight: 700;
  line-height: 1.3;
  letter-spacing: -0.02em;
  margin-top: 0.4em;
  margin-bottom: 0.65em;
  color: var(--color-text-primary);
}

.custom-editor-wrapper .milkdown .ProseMirror h2 {
  font-size: 1.35rem;
  font-weight: 650;
  line-height: 1.38;
  letter-spacing: -0.015em;
  margin-top: 1.5em;
  margin-bottom: 0.55em;
  color: var(--color-text-primary);
}

.custom-editor-wrapper .milkdown .ProseMirror h3 {
  font-size: 1.125rem;
  font-weight: 600;
  line-height: 1.45;
  margin-top: 1.25em;
  margin-bottom: 0.45em;
  color: var(--color-text-primary);
}

.custom-editor-wrapper .milkdown .ProseMirror p {
  margin-bottom: 0.85em;
}

.custom-editor-wrapper .milkdown .ProseMirror blockquote {
  margin: 1em 0;
  padding: 0.35em 0 0.35em 1em;
  border-left: 3px solid var(--color-accent);
  color: var(--color-text-secondary);
  background: transparent;
}

.custom-editor-wrapper .milkdown .ProseMirror blockquote::before {
  display: none;
}

.custom-editor-wrapper .milkdown .ProseMirror code {
  font-family: var(--font-mono);
  font-size: 0.875em;
  padding: 2px 6px;
  border-radius: 5px;
  background: var(--color-bg-input);
  color: var(--color-accent);
}

.custom-editor-wrapper .milkdown .ProseMirror pre {
  margin: 1em 0;
  padding: 14px 16px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--color-border-light);
  background: var(--color-bg-primary);
  overflow-x: auto;
}

.custom-editor-wrapper .milkdown .ProseMirror pre code {
  padding: 0;
  background: transparent;
  color: var(--color-text-primary);
}

.custom-editor-wrapper .milkdown .ProseMirror img {
  border-radius: var(--radius-sm);
  border: 1px solid var(--color-border-light);
  max-width: 100%;
}

.custom-editor-wrapper .milkdown .ProseMirror hr {
  border: none;
  border-top: 1px solid var(--color-border-light);
  margin: 1.5em 0;
}

.custom-editor-wrapper .milkdown .ProseMirror a {
  color: var(--color-accent);
  text-decoration: underline;
  text-underline-offset: 3px;
}

.custom-editor-wrapper .milkdown .ProseMirror input[type="checkbox"] {
  accent-color: var(--color-accent);
}

.mobile-more-btn {
  display: none;
}

.toolbar-more {
  display: contents;
}

/* Desktop logical grouping: Marks | Headings | Lists | Media */
.tb-bold { order: 1; }
.tb-italic { order: 2; }
.tb-strike { order: 3; }
.tb-div-1 { order: 4; }
.tb-h2 { order: 5; }
.tb-h3 { order: 6; }
.tb-div-2 { order: 7; }
.tb-bullet { order: 8; }
.tb-ordered { order: 9; }
.tb-task { order: 10; }
.tb-div-3 { order: 11; }
.tb-image { order: 12; }
.tb-file { order: 13; }

@media (max-width: 768px) {
  .custom-editor-wrapper .milkdown .ProseMirror {
    max-width: none;
    padding: 18px 18px 48px;
  }

  .custom-editor-wrapper .milkdown .ProseMirror h1 {
    font-size: 1.625rem;
    line-height: 1.3;
  }

  .custom-editor-wrapper .milkdown .ProseMirror h2 {
    font-size: 1.3rem;
    line-height: 1.4;
  }

  .editor-content-area {
    order: 1;
  }

  .editor-toolbar {
    order: 2;
    justify-content: space-between;
    border-bottom: none;
    border-top: 1px solid var(--color-border-light);
    padding: 6px 8px;
    padding-bottom: max(6px, env(safe-area-inset-bottom, 0px));
    gap: 4px 0;
  }

  .editor-toolbar .toolbar-btn {
    order: 0;
    width: 44px;
    height: 44px;
    border-radius: var(--radius-sm);
  }

  .mobile-more-btn {
    display: inline-flex !important;
    align-items: center;
    justify-content: center;
  }

  .editor-toolbar .toolbar-divider {
    display: none;
  }

  .toolbar-more {
    display: none;
  }

  .toolbar-more.is-open {
    display: flex;
    order: -1;
    flex: 0 0 100%;
    align-items: center;
    justify-content: space-between;
    padding-bottom: 4px;
    border-bottom: 1px solid var(--color-border-light);
    margin-bottom: 4px;
  }
}
</style>
