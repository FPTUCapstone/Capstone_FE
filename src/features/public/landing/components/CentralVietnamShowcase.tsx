/* eslint-disable @next/next/no-img-element */
'use client';

import { useState } from 'react';
import Link from 'next/link';
import { CENTRAL_DESTINATIONS, type DestinationHighlight } from '@/data/landingData';
import type { DestinationEntry } from '@/features/admin/landing-content/landingContent';
import { ROUTES } from '@/lib/routes';
import { safeLandingUrl } from '../landingUrl';

interface CentralVietnamShowcaseProps {
  activeCity?: DestinationHighlight['id'];
  onSelectCity?: (city: DestinationHighlight['id']) => void;
  destinations?: DestinationEntry[];
}

export function CentralVietnamShowcase({ activeCity, onSelectCity, destinations }: CentralVietnamShowcaseProps) {
  const [selection, setSelection] = useState('');
  const [failedImage, setFailedImage] = useState<string | null>(null);
  const options = destinations ?? CENTRAL_DESTINATIONS;
  const selectedId = destinations ? selection : activeCity ?? selection;
  const entry = options.find((option) => option.id === selectedId) ?? options[0];
  const guide = destinations ? undefined : CENTRAL_DESTINATIONS.find((city) => city.id === entry?.id);
  const image = typeof entry?.image === 'string' ? entry.image : safeLandingUrl(entry?.image?.url);
  const showImage = image && failedImage !== image;

  function selectCity(id: string) {
    setSelection(id);
    if (!destinations) {
      const city = CENTRAL_DESTINATIONS.find((item) => item.id === id);
      if (city) {
        onSelectCity?.(city.id);
        window.dispatchEvent(new CustomEvent('tripmate:select-city', { detail: city.id }));
      }
    }
  }

  return (
    <section id="destinations" aria-labelledby="destination-heading" className="scroll-mt-24 px-4 py-12 sm:px-7 sm:py-16 lg:px-9">
      <div className="flex flex-wrap items-end justify-between gap-5">
        <h2 id="destination-heading" className="font-[family-name:var(--font-bricolage)] text-3xl font-extrabold tracking-tight text-text-primary sm:text-4xl">Chọn điểm dừng chân</h2>
        {options.length > 1 && (
          <div role="group" aria-label="Chọn điểm đến" className="flex max-w-full flex-wrap gap-1 rounded-2xl border border-border bg-white p-1">
            {options.map((city) => (
              <button key={city.id} type="button" onClick={() => selectCity(city.id)}
                aria-label={`Chọn điểm đến ${city.name}`} aria-pressed={city.id === entry?.id}
                className={`min-h-11 rounded-xl px-3.5 text-sm font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${city.id === entry?.id ? 'bg-primary text-white' : 'text-text-secondary hover:bg-soft-accent'}`}>
                {city.name}
              </button>
            ))}
          </div>
        )}
      </div>

      {entry ? (
        <article className={`mt-6 overflow-hidden rounded-3xl border border-border bg-white ${showImage ? 'grid md:grid-cols-[1.12fr_1fr]' : ''}`}>
          {showImage && (
            <figure className="relative min-h-56 overflow-hidden bg-soft-accent md:min-h-80">
              <img src={image} alt={guide?.imageAlt ?? entry.name} loading="lazy" onError={() => setFailedImage(image)}
                className="absolute inset-0 h-full w-full object-cover" />
              {guide && (
                <figcaption className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/80 to-transparent px-4 pb-2 pt-10 text-[11px] text-white">
                  Ảnh <a href={guide.source} className="underline underline-offset-2">{guide.photographer}</a>
                  {' · '}<a href={guide.licenseUrl} className="underline underline-offset-2">{guide.license}</a>
                </figcaption>
              )}
            </figure>
          )}
          <div className="flex min-w-0 flex-col justify-center gap-4 p-6 sm:p-8">
            <h3 className="break-words font-[family-name:var(--font-bricolage)] text-3xl font-extrabold tracking-tight text-primary sm:text-4xl">{entry.name}</h3>
            <p className="max-w-[60ch] break-words text-sm leading-relaxed text-text-secondary sm:text-base">{entry.description}</p>
            {guide && (
              <ul aria-label="Gợi ý điểm dừng" className="flex flex-wrap gap-x-3 gap-y-1 border-t border-border pt-4 text-sm font-semibold text-primary">
                {guide.topPois.map((poi) => <li key={poi} className="flex items-center gap-2"><span aria-hidden="true" className="size-1.5 rounded-full bg-accent" />{poi}</li>)}
              </ul>
            )}
            <Link href={ROUTES.pois} className="inline-flex min-h-11 w-fit items-center gap-2 text-sm font-bold text-primary underline decoration-primary/40 underline-offset-4 hover:decoration-primary focus-visible:outline-2 focus-visible:outline-primary">
              Khám phá địa điểm <span aria-hidden="true">↗</span>
            </Link>
          </div>
        </article>
      ) : (
        <div className="mt-5">
          <Link href={ROUTES.pois} className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4">Khám phá địa điểm</Link>
        </div>
      )}
    </section>
  );
}
