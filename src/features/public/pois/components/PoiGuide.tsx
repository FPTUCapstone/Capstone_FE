import type { Guide } from '../services/guide';

export function PoiGuide({ guide, tips }: { guide: Guide; tips?: string | null }) {
  const sections = guide.sections.map(section => ({ ...section,
    lines: section.lines.filter(line => line !== tips?.trim()),
  })).filter(section => section.lines.length);
  if (!sections.length) return null;
  const links = new Map(guide.sources.map(source => [source.url, source.publisher]));
  return <div className="mt-6 break-words">
    <nav aria-label="Trong hướng dẫn" className="flex flex-wrap gap-x-4 border-y border-brand-border">
      {sections.map(s => <a key={s.id} className="inline-flex min-h-11 items-center text-sm font-bold text-primary underline"
        href={'#guide-' + s.id}>{s.heading}</a>)}
    </nav>
    {sections.map(s => <section key={s.id} id={'guide-' + s.id} className="mt-7 scroll-mt-24">
      <h3 className="text-xl font-bold">{s.heading}</h3>
      <ul className="mt-3 list-disc space-y-2 pl-5 leading-7 text-brand-textSecondary">
        {s.lines.map((line,i) => <li key={i}>{line}</li>)}
      </ul>
    </section>)}
    <details className="mt-4 text-sm"><summary className="cursor-pointer py-3 font-semibold">Nguồn thông tin</summary>
      {Array.from(links, ([url, publisher]) => <a key={url} className="block py-2 text-primary underline"
        href={url} target="_blank" rel="noopener noreferrer nofollow">{publisher}</a>)}
    </details>
  </div>;
}
