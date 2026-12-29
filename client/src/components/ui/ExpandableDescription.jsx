import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';

export function ExpandableDescription({ text = '', maxChars = 280, maxLines = 5 }) {
  const [expanded, setExpanded] = useState(false);
  const normalized = String(text || '').trim();

  if (!normalized) return null;

  const lineCount = normalized.split(/\r?\n/).length;
  const shouldTruncate = normalized.length > maxChars || lineCount > maxLines;

  let displayText = normalized;
  if (shouldTruncate && !expanded) {
    const byChars = normalized.slice(0, maxChars);
    const lines = byChars.split(/\r?\n/);
    if (lines.length > maxLines) {
      displayText = `${lines.slice(0, maxLines).join('\n').trimEnd()}…`;
    } else {
      const lastSpace = byChars.lastIndexOf(' ');
      const cut = lastSpace > maxChars * 0.6 ? byChars.slice(0, lastSpace) : byChars;
      displayText = `${cut.trimEnd()}…`;
    }
  }

  return (
    <div className="space-y-2.5">
      <p className="whitespace-pre-line break-words text-sm leading-relaxed text-on-surface/90">
        {displayText}
      </p>
      {shouldTruncate && (
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          className="inline-flex items-center gap-1 text-xs font-semibold text-on-surface underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          {expanded ? (
            <>
              Read Less
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            </>
          ) : (
            <>
              Read More
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            </>
          )}
        </button>
      )}
    </div>
  );
}
