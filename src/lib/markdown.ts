// Lightweight markdown -> HTML renderer for our controlled article output.
// Supports: # / ## / ### headings, paragraphs, > blockquotes, **bold**,
// *italic*, --- hr, - / 1. lists. Inputs are escaped first.

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderInline(line: string): string {
  // 先把 markdown 图片语法替换成占位，避免被 escape
  const imgTokens: string[] = [];
  const withPlaceholders = line.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (_, alt: string, url: string) => {
    const safeAlt = alt.replace(/"/g, '&quot;');
    const safeUrl = url.replace(/"/g, '&quot;').replace(/</g, '%3C').replace(/>/g, '%3E');
    imgTokens.push(`<img src="${safeUrl}" alt="${safeAlt}" loading="lazy" />`);
    return `\u0001IMG${imgTokens.length - 1}\u0001`;
  });
  let out = escapeHtml(withPlaceholders);
  // 高亮：==text==
  out = out.replace(/==([^=\n]+)==/g, '<mark class="hl-red">$1</mark>');
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
  out = out.replace(/`([^`]+)`/g, '<code>$1</code>');
  // 还原图片占位
  out = out.replace(/\u0001IMG(\d+)\u0001/g, (_, i: string) => imgTokens[Number(i)] || '');
  return out;
}

export function renderMarkdown(md: string): string {
  if (!md) return '';
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];

  let i = 0;
  let listOpen: 'ul' | 'ol' | null = null;
  let paraBuf: string[] = [];

  const flushPara = () => {
    if (paraBuf.length > 0) {
      const text = paraBuf.join(' ').trim();
      if (text) out.push(`<p>${renderInline(text)}</p>`);
      paraBuf = [];
    }
  };

  const closeList = () => {
    if (listOpen) {
      out.push(`</${listOpen}>`);
      listOpen = null;
    }
  };

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      flushPara();
      closeList();
      i++;
      continue;
    }

    if (/^#{1,6}\s+/.test(trimmed)) {
      flushPara();
      closeList();
      const m = trimmed.match(/^(#{1,6})\s+(.*)$/);
      if (m) {
        const level = Math.min(m[1].length, 6);
        out.push(`<h${level}>${renderInline(m[2].trim())}</h${level}>`);
      }
      i++;
      continue;
    }

    if (/^>\s?/.test(trimmed)) {
      flushPara();
      closeList();
      const buf: string[] = [];
      while (i < lines.length && /^>\s?/.test(lines[i].trim())) {
        buf.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      out.push(`<blockquote>${renderInline(buf.join(' '))}</blockquote>`);
      continue;
    }

    if (/^---+$/.test(trimmed)) {
      flushPara();
      closeList();
      out.push('<hr/>');
      i++;
      continue;
    }

    const ulMatch = trimmed.match(/^[-*]\s+(.*)$/);
    const olMatch = trimmed.match(/^(\d+)\.\s+(.*)$/);
    if (ulMatch || olMatch) {
      flushPara();
      const want: 'ul' | 'ol' = ulMatch ? 'ul' : 'ol';
      if (listOpen && listOpen !== want) closeList();
      if (!listOpen) {
        out.push(`<${want}>`);
        listOpen = want;
      }
      const itemText = ulMatch ? ulMatch[1] : olMatch![2];
      out.push(`<li>${renderInline(itemText)}</li>`);
      i++;
      continue;
    }

    closeList();
    paraBuf.push(trimmed);
    i++;
  }

  flushPara();
  closeList();
  return out.join('\n');
}
