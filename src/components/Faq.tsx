import faq from '@/data/faq.json';
import { Reveal, SectionHead } from '@/components/Reveal';

type FaqMap = Record<string, { title: string; items: { q: string; a: string }[] }>;

// Plain <details> elements: the answers are always in the page's HTML, so
// search engines and AI crawlers can read them, and people can open/close them.
export function Faq({ route }: { route: string }) {
  const block = (faq as FaqMap)[route];
  if (!block) return null;
  return (
    <section className="mx-auto max-w-4xl px-5 py-20 md:py-24">
      <Reveal>
        <SectionHead eyebrow="שאלות נפוצות" title={block.title} />
      </Reveal>
      <div className="mt-10 space-y-3">
        {block.items.map((it) => (
          <details key={it.q} className="group rounded-2xl border border-border bg-card p-5 open:border-teal/50">
            <summary className="cursor-pointer list-none font-display text-lg font-black text-navy marker:content-none [&::-webkit-details-marker]:hidden">
              {it.q}
            </summary>
            <p className="mt-3 leading-relaxed text-muted-foreground">{it.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
