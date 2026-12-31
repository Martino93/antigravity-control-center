import React, { useMemo } from 'react';
import katex from 'katex';

interface MathTexProps {
  tex: string;
  display?: boolean;
  className?: string;
}

export const MathTex: React.FC<MathTexProps> = ({ tex, display = false, className = '' }) => {
  const html = useMemo(() => {
    try {
      return katex.renderToString(tex, {
        displayMode: display,
        throwOnError: false,
        strict: false,
        trust: false,
      });
    } catch {
      return tex;
    }
  }, [tex, display]);

  if (display) {
    return (
      <div
        className={`math-display ${className}`}
        dangerouslySetInnerHTML={{ __html: html }}
      />
    );
  }

  return (
    <span
      className={`math-inline ${className}`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
};

interface RichMathTextProps {
  text: string;
  className?: string;
}

/**
 * Renders prose containing inline $...$ LaTeX segments cleanly with KaTeX
 * while preserving normal React text nodes around them.
 */
export const RichMathText: React.FC<RichMathTextProps> = ({ text, className = '' }) => {
  const segments = useMemo(() => {
    const parts: { kind: 'text' | 'display' | 'inline'; content: string }[] = [];
    const regex = /\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g;
    let lastIdx = 0;
    let match: RegExpExecArray | null;

    while ((match = regex.exec(text)) !== null) {
      if (match.index > lastIdx) {
        parts.push({ kind: 'text', content: text.slice(lastIdx, match.index) });
      }
      if (match[1] !== undefined) {
        parts.push({ kind: 'display', content: match[1].trim() });
      } else if (match[2] !== undefined) {
        parts.push({ kind: 'inline', content: match[2].trim() });
      }
      lastIdx = regex.lastIndex;
    }
    if (lastIdx < text.length) {
      parts.push({ kind: 'text', content: text.slice(lastIdx) });
    }
    return parts;
  }, [text]);

  return (
    <span className={className}>
      {segments.map((seg, i) => {
        if (seg.kind === 'display') {
          return <MathTex key={i} tex={seg.content} display />;
        }
        if (seg.kind === 'inline') {
          return <MathTex key={i} tex={seg.content} />;
        }
        return <React.Fragment key={i}>{seg.content}</React.Fragment>;
      })}
    </span>
  );
};
