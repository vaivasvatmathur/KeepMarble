"use client";
import { useEffect, useState } from "react";

/** The page's own list of contents. It marks the part that is being read. */
export function Contents({ parts }: { parts: readonly { id: string; name: string }[] }) {
  const [at, setAt] = useState(parts[0]!.id);
  useEffect(() => {
    const seen = new IntersectionObserver((entries) => { for (const e of entries) if (e.isIntersecting) setAt(e.target.id); }, { rootMargin: "-25% 0px -70% 0px" });
    for (const { id } of parts) { const el = document.getElementById(id); if (el) seen.observe(el); }
    return () => seen.disconnect();
  }, [parts]);
  return (
    <nav aria-label="On this page" className="hidden lg:block">
      <ul className="contents-list">
        {parts.map(({ id, name }) => <li key={id}><a href={`#${id}`} aria-current={at === id ? "true" : undefined}>{name}</a></li>)}
      </ul>
    </nav>
  );
}
