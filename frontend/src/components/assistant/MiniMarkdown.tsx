import { Fragment } from "react";

// Minimal, XSS-safe markdown for assistant replies: **bold**, "* " / "- " bullets, paragraphs.
// Renders React nodes only — never dangerouslySetInnerHTML.
function renderInline(text: string, keyBase: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) =>
    part.startsWith("**") && part.endsWith("**") && part.length > 4 ? (
      <strong key={`${keyBase}-${i}`} className="font-semibold text-amber-200">
        {part.slice(2, -2)}
      </strong>
    ) : (
      <Fragment key={`${keyBase}-${i}`}>{part}</Fragment>
    ),
  );
}

export function MiniMarkdown({ text }: { text: string }) {
  const lines = text.split("\n");
  const blocks: React.ReactNode[] = [];
  let bullets: { text: string; depth: number }[] = [];

  const flush = (key: string) => {
    if (bullets.length === 0) return;
    blocks.push(
      <ul key={key} className="my-1.5 space-y-1">
        {bullets.map((b, i) => (
          <li key={i} className="flex gap-2" style={{ paddingLeft: b.depth * 12 }}>
            <span aria-hidden className="mt-[0.55em] h-1 w-1 shrink-0 rounded-full bg-amber-400/80" />
            <span>{renderInline(b.text, `${key}-${i}`)}</span>
          </li>
        ))}
      </ul>,
    );
    bullets = [];
  };

  lines.forEach((raw, i) => {
    const match = raw.match(/^(\s*)[*-]\s+(.*)$/);
    if (match) {
      bullets.push({ text: match[2], depth: Math.min(Math.floor(match[1].length / 2), 2) });
      return;
    }
    flush(`ul-${i}`);
    if (raw.trim()) {
      blocks.push(
        <p key={`p-${i}`} className="my-1">
          {renderInline(raw, `p-${i}`)}
        </p>,
      );
    }
  });
  flush("ul-end");
  return <>{blocks}</>;
}