import React, { useEffect, useId, useMemo, useState } from 'react';
import katex from 'katex';
import { marked } from 'marked';

marked.setOptions({
  gfm: true,
  breaks: true,
});

let mermaidInitialized = false;

function sanitizeHtml(html: string): string {
  if (typeof DOMParser === 'undefined') return html;
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const forbiddenTags = [
    'script',
    'iframe',
    'object',
    'embed',
    'form',
    'textarea',
    'button',
    'style',
    'link',
    'meta',
    'base',
  ];
  for (const tag of forbiddenTags) {
    doc.querySelectorAll(tag).forEach((el) => el.remove());
  }

  doc.querySelectorAll('input').forEach((el) => {
    if (el.getAttribute('type')?.toLowerCase() === 'checkbox') {
      el.setAttribute('disabled', '');
    } else {
      el.remove();
    }
  });

  doc.querySelectorAll('*').forEach((el) => {
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();
      const val = attr.value.trim().toLowerCase();
      if (name.startsWith('on') || name === 'srcdoc') {
        el.removeAttribute(attr.name);
      } else if (
        (name === 'href' || name === 'src' || name === 'xlink:href' || name === 'action') &&
        (val.startsWith('javascript:') ||
          val.startsWith('vbscript:') ||
          val.startsWith('data:text/html'))
      ) {
        el.removeAttribute(attr.name);
      }
    }
    if (el.tagName === 'A') {
      el.setAttribute('target', '_blank');
      el.setAttribute('rel', 'noopener noreferrer');
    }
  });

  return doc.body.innerHTML;
}

const MermaidBlock: React.FC<{ code: string }> = ({ code }) => {
  const reactId = useId().replace(/:/g, '');
  const [svg, setSvg] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setFailed(false);
    setSvg(null);

    (async () => {
      try {
        const mermaidMod = await import('mermaid');
        const mermaid = mermaidMod.default;
        if (!mermaidInitialized) {
          mermaid.initialize({
            startOnLoad: false,
            theme: 'neutral',
            securityLevel: 'strict',
            suppressErrorRendering: true,
            fontFamily: 'Inter, Noto Sans SC, sans-serif',
          });
          mermaidInitialized = true;
        }
        const trimmed = code.trim();
        if (!trimmed) {
          if (!cancelled) setFailed(true);
          return;
        }
        const renderId = `mmd_${reactId}_${Date.now()}`;
        const { svg: rendered } = await mermaid.render(renderId, trimmed);
        if (!cancelled) setSvg(rendered);
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [code, reactId]);

  if (failed) {
    return (
      <pre className="bg-stone-900 text-stone-100 rounded-xl p-3.5 text-xs font-mono overflow-x-auto my-2">
        {code}
      </pre>
    );
  }

  if (!svg) {
    return (
      <div className="my-2 px-4 py-3 rounded-xl bg-stone-50 border border-stone-200 text-xs text-stone-400">
        正在渲染结构图...
      </div>
    );
  }

  return (
    <div
      className="my-3 p-4 rounded-xl bg-white border border-stone-200 overflow-x-auto flex justify-center"
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
};

function renderMarkdownWithKatex(mdText: string): string {
  const mathTokens: string[] = [];
  const placeholder = (i: number) => `@@MATH_TOKEN_${i}@@`;

  // Protect code blocks first so $ or \ inside code is not treated as math
  const codeBlocks: string[] = [];
  let working = mdText.replace(/```[\s\S]*?```|`[^`\n]+`/g, (match) => {
    const idx = codeBlocks.length;
    codeBlocks.push(match);
    return `@@CODE_TOKEN_${idx}@@`;
  });

  // Display math $$...$$ and \[...\]
  working = working.replace(/\$\$([\s\S]+?)\$\$/g, (_, expr) => {
    const idx = mathTokens.length;
    mathTokens.push(
      katex.renderToString(expr.trim(), { displayMode: true, throwOnError: false })
    );
    return placeholder(idx);
  });

  working = working.replace(/\\\[([\s\S]+?)\\\]/g, (_, expr) => {
    const idx = mathTokens.length;
    mathTokens.push(
      katex.renderToString(expr.trim(), { displayMode: true, throwOnError: false })
    );
    return placeholder(idx);
  });

  // Inline math \(...\)
  working = working.replace(/\\\(([^\n]+?)\\\)/g, (_, expr) => {
    const trimmed = String(expr).trim();
    if (!trimmed) return _;
    const idx = mathTokens.length;
    mathTokens.push(
      katex.renderToString(trimmed, { displayMode: false, throwOnError: false })
    );
    return placeholder(idx);
  });

  // Inline math $...$ (avoid currency spans like "$50 到 $100")
  working = working.replace(/(?<!\\)\$(?!\s)([^\n$]+?)(?<!\s)\$(?!\d)/g, (full, expr) => {
    const trimmed = String(expr).trim();
    if (!trimmed || /^\d+(?:[.,]\d+)?$/.test(trimmed)) return full;
    if (/^\d/.test(trimmed) && /[\u4e00-\u9fa5]/.test(trimmed) && !/[=+\-*/^_\\<>()]/.test(trimmed)) {
      return full;
    }
    const idx = mathTokens.length;
    mathTokens.push(
      katex.renderToString(trimmed, { displayMode: false, throwOnError: false })
    );
    return placeholder(idx);
  });

  // Escape UML stereotypes like <<include>> / <<extend>> so marked doesn't strip them as HTML tags
  working = working.replace(/<<([a-zA-Z0-9_-]+)>>/g, '&lt;&lt;$1&gt;&gt;');

  // Restore code tokens before marked parses
  working = working.replace(/@@CODE_TOKEN_(\d+)@@/g, (_, idx) => codeBlocks[Number(idx)] || '');

  const rawHtml = marked.parse(working, { async: false }) as string;
  let html = sanitizeHtml(rawHtml);

  // Restore rendered KaTeX HTML
  html = html.replace(/@@MATH_TOKEN_(\d+)@@/g, (_, idx) => mathTokens[Number(idx)] || '');
  return html;
}

export function renderInlineWithKatex(text: string): string {
  if (!text) return '';
  const mathTokens: string[] = [];
  const placeholder = (i: number) => `@@INLINE_MATH_${i}@@`;

  const codeSpans: string[] = [];
  let working = text.replace(/`[^`\n]+`/g, (match) => {
    const idx = codeSpans.length;
    codeSpans.push(match);
    return `@@INLINE_CODE_${idx}@@`;
  });

  working = working.replace(/\\\(([^\n]+?)\\\)/g, (full, expr) => {
    const trimmed = String(expr).trim();
    if (!trimmed) return full;
    const idx = mathTokens.length;
    mathTokens.push(katex.renderToString(trimmed, { displayMode: false, throwOnError: false }));
    return placeholder(idx);
  });

  working = working.replace(/(?<!\\)\$(?!\s)([^\n$]+?)(?<!\s)\$(?!\d)/g, (full, expr) => {
    const trimmed = String(expr).trim();
    if (!trimmed || /^\d+(?:[.,]\d+)?$/.test(trimmed)) return full;
    if (/^\d/.test(trimmed) && /[\u4e00-\u9fa5]/.test(trimmed) && !/[=+\-*/^_\\<>()]/.test(trimmed)) {
      return full;
    }
    const idx = mathTokens.length;
    mathTokens.push(katex.renderToString(trimmed, { displayMode: false, throwOnError: false }));
    return placeholder(idx);
  });

  working = working.replace(/<<([a-zA-Z0-9_-]+)>>/g, '&lt;&lt;$1&gt;&gt;');
  working = working.replace(/@@INLINE_CODE_(\d+)@@/g, (_, idx) => codeSpans[Number(idx)] || '');

  const rawHtml = marked.parseInline(working, { async: false }) as string;
  let html = sanitizeHtml(rawHtml);
  html = html.replace(/@@INLINE_MATH_(\d+)@@/g, (_, idx) => mathTokens[Number(idx)] || '');
  return html;
}

export const InlineRichText: React.FC<{ text: string; className?: string }> = ({
  text,
  className = '',
}) => {
  const html = useMemo(() => renderInlineWithKatex(text), [text]);
  return <span className={className} dangerouslySetInnerHTML={{ __html: html }} />;
};

const MarkdownBlock: React.FC<{ text: string }> = React.memo(({ text }) => {
  const html = useMemo(() => renderMarkdownWithKatex(text), [text]);
  return <div dangerouslySetInnerHTML={{ __html: html }} />;
});

interface Props {
  content: string;
  className?: string;
}

export const RichContent: React.FC<Props> = ({ content, className = '' }) => {
  const blocks = useMemo(() => {
    if (!content) return [];
    const result: Array<{ type: 'markdown' | 'mermaid'; text: string }> = [];
    const regex = /```mermaid\s*\n([\s\S]*?)```/gi;
    let lastIndex = 0;
    let match: RegExpExecArray | null;

    while ((match = regex.exec(content)) !== null) {
      if (match.index > lastIndex) {
        result.push({ type: 'markdown', text: content.slice(lastIndex, match.index) });
      }
      result.push({ type: 'mermaid', text: match[1] });
      lastIndex = regex.lastIndex;
    }

    if (lastIndex < content.length) {
      result.push({ type: 'markdown', text: content.slice(lastIndex) });
    }
    return result;
  }, [content]);

  return (
    <div className={`rich-prose ${className}`}>
      {blocks.map((block, idx) =>
        block.type === 'mermaid' ? (
          <MermaidBlock key={idx} code={block.text} />
        ) : (
          <MarkdownBlock key={idx} text={block.text} />
        )
      )}
    </div>
  );
};
