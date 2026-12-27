"use client";

/**
 * GenieMessageText \u2014 renders the assistant's streamed markdown-ish text as real,
 * properly laid-out HTML instead of a single unbroken paragraph.
 *
 * Why this exists: the Genie model's replies routinely include numbered lists
 * ("1. **Chaat Hub 1** \u2013 South Indian, \u2b50 4.7, 35 min"), bold restaurant names, and
 * multiple paragraphs \u2014 but the raw string was being dropped straight into a <div>,
 * so newlines and markdown syntax never became visual structure. A user asking for
 * "something spicy under \u20b9300" would get back five numbered restaurant lines that all
 * ran together into one paragraph with literal "1." "2." "3." text in the middle.
 *
 * This is intentionally a small hand-rolled parser (no remark/markdown-it dependency)
 * covering exactly what the Genie system prompt's output style produces:
 *   - numbered lists ("1. ...", "2. ...")
 *   - bullet lists ("- ..." / "* ...")
 *   - **bold** inline spans
 *   - blank-line-separated paragraphs
 * It deliberately does NOT support arbitrary markdown (tables, code fences, links) \u2014
 * those aren't part of Genie's reply style, and a tiny parser keeps bundle size down
 * instead of pulling in a full markdown engine for five cases.
 */

import type { ReactNode } from "react";

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={`${keyPrefix}-b-${i}`} className="font-semibold text-cardamom-900 dark:text-cardamom-50">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={`${keyPrefix}-t-${i}`}>{part}</span>;
  });
}

interface Block {
  type: "paragraph" | "ordered-list" | "unordered-list";
  lines: string[];
}

function parseBlocks(raw: string): Block[] {
  const lines = raw.replace(/\r\n/g, "\n").split("\n");
  const blocks: Block[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed === "") continue;

    const orderedMatch = trimmed.match(/^\d+\.\s+(.*)$/);
    const bulletMatch = trimmed.match(/^[-*]\s+(.*)$/);

    if (orderedMatch) {
      const last = blocks[blocks.length - 1];
      if (last && last.type === "ordered-list") {
        last.lines.push(orderedMatch[1]);
      } else {
        blocks.push({ type: "ordered-list", lines: [orderedMatch[1]] });
      }
    } else if (bulletMatch) {
      const last = blocks[blocks.length - 1];
      if (last && last.type === "unordered-list") {
        last.lines.push(bulletMatch[1]);
      } else {
        blocks.push({ type: "unordered-list", lines: [bulletMatch[1]] });
      }
    } else {
      const last = blocks[blocks.length - 1];
      if (last && last.type === "paragraph") {
        last.lines.push(trimmed);
      } else {
        blocks.push({ type: "paragraph", lines: [trimmed] });
      }
    }
  }

  return blocks;
}

export function GenieMessageText({ text }: { text: string }) {
  const blocks = parseBlocks(text);

  return (
    <div className="space-y-2">
      {blocks.map((block, bi) => {
        if (block.type === "ordered-list") {
          return (
            <ol key={bi} className="list-decimal space-y-1.5 pl-5 marker:font-semibold marker:text-saffron-600">
              {block.lines.map((line, li) => (
                <li key={li} className="leading-snug">
                  {renderInline(line, `${bi}-${li}`)}
                </li>
              ))}
            </ol>
          );
        }
        if (block.type === "unordered-list") {
          return (
            <ul key={bi} className="list-disc space-y-1.5 pl-5 marker:text-saffron-500">
              {block.lines.map((line, li) => (
                <li key={li} className="leading-snug">
                  {renderInline(line, `${bi}-${li}`)}
                </li>
              ))}
            </ul>
          );
        }
        return (
          <p key={bi} className="leading-relaxed">
            {renderInline(block.lines.join(" "), `${bi}`)}
          </p>
        );
      })}
    </div>
  );
}
