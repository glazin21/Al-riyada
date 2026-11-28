import { Fragment, type ReactNode } from "react";

// Renders the small markdown subset used by editable pages and posts (## / ### headings,
// - and 1. lists, > quotes, **bold**, [links](url)). Builds React elements, never raw HTML,
// so editor content cannot inject markup or scripts.

function safeHref(url: string): string | null {
  const u = url.trim();
  if (/^(https?:\/\/|mailto:)/i.test(u) || (u.startsWith("/") && !u.startsWith("//"))) return u;
  return null;
}

function inline(text: string, key: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    if (m[1]) out.push(<strong key={`${key}-b${i}`}>{m[1]}</strong>);
    else {
      const href = safeHref(m[3]);
      out.push(
        href ? (
          <a
            key={`${key}-a${i}`}
            href={href}
            rel={href.startsWith("http") ? "noopener noreferrer" : undefined}
            target={href.startsWith("http") ? "_blank" : undefined}
          >
            {m[2]}
          </a>
        ) : (
          m[2]
        ),
      );
    }
    last = re.lastIndex;
    i++;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function Markdown({
  source,
  className = "prose-school",
}: {
  source: string;
  className?: string;
}) {
  const lines = (source ?? "").replace(/\r\n/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  let list: { type: "ul" | "ol"; items: string[] } | null = null;
  let para: string[] = [];

  const flushPara = () => {
    if (para.length) {
      const k = `p${blocks.length}`;
      blocks.push(<p key={k}>{inline(para.join(" "), k)}</p>);
      para = [];
    }
  };
  const flushList = () => {
    if (list) {
      const k = `l${blocks.length}`;
      const items = list.items.map((it, j) => <li key={j}>{inline(it, `${k}-${j}`)}</li>);
      blocks.push(list.type === "ul" ? <ul key={k}>{items}</ul> : <ol key={k}>{items}</ol>);
      list = null;
    }
  };

  for (const raw of lines) {
    const line = raw.trimEnd();
    const t = line.trim();
    if (!t) {
      flushPara();
      flushList();
      continue;
    }
    let m: RegExpMatchArray | null;
    if ((m = t.match(/^(#{2,3})\s+(.*)$/))) {
      flushPara();
      flushList();
      const k = `h${blocks.length}`;
      blocks.push(
        m[1].length === 2 ? <h2 key={k}>{inline(m[2], k)}</h2> : <h3 key={k}>{inline(m[2], k)}</h3>,
      );
    } else if ((m = t.match(/^[-*]\s+(.*)$/))) {
      flushPara();
      if (!list || list.type !== "ul") {
        flushList();
        list = { type: "ul", items: [] };
      }
      list.items.push(m[1]);
    } else if ((m = t.match(/^\d+[.)]\s+(.*)$/))) {
      flushPara();
      if (!list || list.type !== "ol") {
        flushList();
        list = { type: "ol", items: [] };
      }
      list.items.push(m[1]);
    } else if ((m = t.match(/^>\s?(.*)$/))) {
      flushPara();
      flushList();
      const k = `q${blocks.length}`;
      blocks.push(<blockquote key={k}>{inline(m[1], k)}</blockquote>);
    } else {
      flushList();
      para.push(t);
    }
  }
  flushPara();
  flushList();
  return (
    <div className={className}>
      {blocks.map((b, i) => (
        <Fragment key={i}>{b}</Fragment>
      ))}
    </div>
  );
}

/** Plain-text excerpt for cards. */
export function excerpt(source: string, max = 160): string {
  const text = (source ?? "")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^[-*>]\s+/gm, "")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
  return text.length > max ? `${text.slice(0, max).trimEnd()}…` : text;
}
