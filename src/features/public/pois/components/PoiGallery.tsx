import { useRef, useState } from 'react';
import type { PoiDetail } from '../types/poi';
import { getPoiCategoryLabel } from '../utils/poiCategoryVisuals';
import { PoiImage } from './PoiImage';

export function PoiGallery({ detail }: { detail: PoiDetail }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState(false);
  const photos = detail.photos;
  const thumb = photos.slice(1, 5);
  const category = getPoiCategoryLabel(detail.categoryName);
  const credit = (n: number) => detail.guide?.credits.find(c => c.photoId === photos[n]?.id);
  const alt = (n: number) => credit(n)?.alt ?? detail.name + ' · ảnh ' + (n + 1);
  const groups = new Map<string, number[]>();
  photos.slice(0, 5).forEach((photo,i) => {
    const caption = photo.caption?.trim();
    if (caption && caption !== detail.name.trim()) groups.set(caption, [...(groups.get(caption) ?? []), i + 1]);
  });
  function move(delta: number) { setIndex(i => (i + delta + photos.length) % photos.length); }
  function close() {
    dialog.current?.close?.();
    dialog.current?.removeAttribute('open');
    setOpen(false);
    trigger.current?.focus();
  }
  function attribution(n: number) {
    const c = credit(n);
    return c && <a href={c.url} rel="noopener noreferrer" target="_blank" className="underline">{c.credit} · {c.license}</a>;
  }

  return <section aria-label="Hình ảnh địa điểm" className="mb-6">
    <div className={'relative grid gap-3 overflow-hidden rounded-3xl ' + (thumb.length ? 'lg:grid-cols-[1.4fr_1fr]' : '')}>
      <PoiImage src={photos[0]?.url ?? null} alt={alt(0)} categoryName={category} className="h-64 w-full rounded-2xl sm:h-96" />
      {thumb.length > 0 && <div data-testid="poi-thumbnails" className={'hidden h-96 gap-3 lg:grid ' +
        (thumb.length === 1 ? 'grid-rows-1' : thumb.length === 2 ? 'grid-rows-2' : 'grid-cols-2 grid-rows-2')}>
        {thumb.map((p,i) => <PoiImage key={p.id} src={p.url} alt={alt(i+1)} categoryName={category}
          className={'h-full min-h-0 w-full rounded-2xl ' + (thumb.length === 3 && !i ? 'col-span-2' : '')} />)}
      </div>}
      {photos.length > 0 && <button ref={trigger} type="button" onClick={() => {
        setIndex(0); setOpen(true); if (dialog.current?.showModal) dialog.current.showModal(); else dialog.current?.setAttribute('open', '');
      }} className="absolute bottom-4 right-4 min-h-11 rounded-xl bg-white px-4 text-sm font-bold text-primary shadow-sm">
        Xem tất cả {photos.length} ảnh
      </button>}
    </div>
    {(groups.size > 0 || photos.slice(0,5).some((_,i) => credit(i))) && <div className="mt-2 text-xs text-brand-textSecondary">
      <p id="photo-credits" className="font-bold">Nguồn ảnh</p>
      <ul aria-labelledby="photo-credits">
        {Array.from(groups, ([caption, ns]) => <li key={caption}>Ảnh {ns.join(', ')} · {caption}</li>)}
        {photos.slice(0,5).map((p,i) => credit(i) && <li key={p.id}>Ảnh {i+1} · {attribution(i)}</li>)}
      </ul>
    </div>}
    <dialog ref={dialog} aria-label="Thư viện ảnh" className="m-auto w-11/12 max-w-4xl rounded-2xl bg-white p-4 backdrop:bg-black/75"
      onCancel={close} onKeyDown={e => {
        if (e.key === 'Escape') { e.preventDefault(); close(); }
        if (e.key === 'ArrowLeft') move(-1);
        if (e.key === 'ArrowRight') move(1);
      }}>
      {open && <div >
        <div className="flex items-center justify-between gap-2">
          <button className="min-h-11 px-2 font-bold" onClick={() => move(-1)}>Trước</button>
          <span aria-live="polite">{index+1} / {photos.length}</span>
          <button className="min-h-11 px-2 font-bold" onClick={() => move(1)}>Sau</button>
          <button className="min-h-11 px-2 font-bold" onClick={close}>Đóng</button>
        </div>
        <PoiImage key={photos[index].id} src={photos[index].url} alt={alt(index)} className="max-h-[70vh] w-full object-contain" />
        <p className="mt-2 text-sm">{photos[index].caption} {attribution(index)}</p>
      </div>}
    </dialog>
  </section>;
}
