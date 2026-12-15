import { remark } from 'remark';
import remarkGfm from 'remark-gfm';

const parser = remark().use(remarkGfm).freeze();
type MarkdownRoot = ReturnType<typeof parser.parse>;
type MarkdownNode = MarkdownRoot | MarkdownRoot['children'][number];

interface PreviewPart {
  text: string;
  url?: string;
}

const blockContainers = new Set(['root', 'blockquote', 'list', 'listItem', 'table', 'tableRow']);

function collectPreviewParts(
  node: MarkdownNode,
  definitions: Map<string, string>,
  parts: PreviewPart[],
): void {
  switch (node.type) {
    case 'text':
      // CommonMark leaves a dangling backslash at the end of a paragraph as literal text.
      parts.push({ text: node.value.replace(/(^|[\s:：])\\(?=[ \t]*(?:\n|$))/g, '$1') });
      return;
    case 'code':
    case 'inlineCode':
      parts.push({ text: node.value });
      return;
    case 'break':
      parts.push({ text: ' ' });
      return;
    case 'html':
      // The parser has already classified angle-bracket autolinks as links.
      parts.push({ text: node.value.replace(/<!--[\s\S]*?-->|<[^>]*>/g, ' ') });
      return;
    case 'image':
    case 'imageReference':
      parts.push({ text: node.alt?.trim() || '图片' });
      return;
    case 'link':
    case 'linkReference': {
      const url = node.type === 'link' ? node.url : definitions.get(node.identifier);
      const label: PreviewPart[] = [];
      for (const child of node.children) collectPreviewParts(child, definitions, label);
      const text = label.map(part => part.text).join('').trim();
      parts.push({ text: text || url || '', url });
      return;
    }
    case 'footnoteDefinition':
      return;
  }

  if ('children' in node) {
    for (const child of node.children) {
      collectPreviewParts(child, definitions, parts);
      if (blockContainers.has(node.type)) parts.push({ text: ' ' });
    }
  }
}

export function markdownToCardPreview(body: string): string {
  if (!body.trim()) return '';

  const root = parser.parse(body);
  const definitions = new Map<string, string>();
  for (const node of root.children) {
    if (node.type === 'definition' && !definitions.has(node.identifier)) {
      definitions.set(node.identifier, node.url);
    }
  }

  const parts: PreviewPart[] = [];
  collectPreviewParts(root, definitions, parts);
  const linksOnly = parts.every(part => part.url || !part.text.trim());
  const preview = parts.map(part => linksOnly ? part.url || part.text : part.text)
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
  return preview.slice(0, 200) || '无文本预览';
}
