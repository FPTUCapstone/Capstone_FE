'use client';

import { useEffect, useRef, useState } from 'react';
import { acceptablePoiPhotos, validatePoiPhotos } from '@/features/admin/create-poi/services/poi-contract';
import type { AdminPoiPhoto } from '../types/update-poi';

export interface PoiPhotoDraft {
  retained: AdminPoiPhoto[];
  files: File[];
  replacements?: { file: File; photo: AdminPoiPhoto }[];
}

interface Props extends PoiPhotoDraft {
  maxPhotos: number;
  disabled: boolean;
  onChange: (draft: PoiPhotoDraft) => void;
}

function PhotoPreview({ file }: { file: File }) {
  const image = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const preview = URL.createObjectURL(file);
    if (image.current) image.current.src = preview;
    return () => URL.revokeObjectURL(preview);
  }, [file]);
  // Local previews do not go through the Next.js image optimizer.
  // eslint-disable-next-line @next/next/no-img-element
  return <img ref={image} alt={file.name} className="aspect-[4/3] w-full rounded-lg object-cover" />;
}

const chooserClass = 'flex min-h-11 cursor-pointer items-center justify-center rounded-xl border border-brand-border bg-brand-surface px-3 py-2 text-sm font-semibold text-brand-textPrimary focus-within:outline-2 focus-within:outline-primary has-disabled:cursor-not-allowed has-disabled:opacity-50';

export function PoiPhotosSection({ retained, files, replacements = [], maxPhotos, disabled, onChange }: Props) {
  const [error, setError] = useState<string | null>(null);
  const update = (next: PoiPhotoDraft) => {
    if (disabled) return;
    const invalid = next.retained.length + next.files.length > maxPhotos
      ? `Mỗi địa điểm có tối đa ${maxPhotos} ảnh. Hãy thay một ảnh hiện có để thêm ảnh mới.`
      : validatePoiPhotos(next.files, maxPhotos);
    setError(invalid);
    if (!invalid) onChange(next);
  };
  return (
    <section aria-labelledby="poi-photos-heading" className="rounded-2xl border border-brand-border bg-white p-5 shadow-xs sm:p-6">
      <h2 id="poi-photos-heading" className="text-base font-bold text-brand-textPrimary">Ảnh địa điểm</h2>
      <p id="poi-photos-help" className="mt-2 text-sm text-brand-textSecondary">
        Tối đa {maxPhotos} ảnh. Chấp nhận JPG, PNG hoặc WebP, tổng dung lượng ảnh mới không quá 4 MB. Bấm Lưu thay đổi để lưu ảnh.
      </p>
      {error ? <p role="alert" className="mt-3 text-sm text-red-700">{error}</p> : null}
      {retained.length + files.length === 0 ? <p className="mt-4 text-sm text-brand-textSecondary">Địa điểm chưa có ảnh.</p> : null}
      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
        {retained.map((photo, index) => (
          <div key={photo.id} className="min-w-0 space-y-2 rounded-xl border border-brand-border p-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photo.url} alt={photo.caption || `Ảnh địa điểm ${index + 1}`} className="aspect-[4/3] w-full rounded-lg object-cover" />
            <label className={chooserClass} htmlFor={`replace-poi-photo-${photo.id}`}>
              Thay ảnh {index + 1}
            <input id={`replace-poi-photo-${photo.id}`} type="file" accept={acceptablePoiPhotos} disabled={disabled}
              className="sr-only" aria-describedby="poi-photos-help" onChange={event => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (file) update({ retained: retained.filter(item => item.id !== photo.id), files: [...files, file], replacements: [...replacements, { file, photo }] });
              }} />
            </label>
          </div>
        ))}
        {files.map((file, index) => (
          <div key={index} className="min-w-0 space-y-2 rounded-xl border border-brand-border p-3">
            <PhotoPreview file={file} />
            <p className="truncate text-xs text-brand-textSecondary">{file.name} · Chưa lưu</p>
            <button type="button" disabled={disabled} onClick={() => {
              const original = replacements.find(item => item.file === file)?.photo;
              update({
                retained: original ? [...retained, original].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id) : retained,
                files: files.filter((_, i) => i !== index),
                replacements: replacements.filter(item => item.file !== file),
              });
            }}
              className="min-h-11 rounded-lg border border-brand-border px-3 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-50">
              Bỏ ảnh đã chọn {index + 1}
            </button>
          </div>
        ))}
      </div>
      <label htmlFor="add-poi-photos" className={`mt-4 ${chooserClass}`}>
        Thêm ảnh địa điểm
      <input id="add-poi-photos" type="file" multiple accept={acceptablePoiPhotos} disabled={disabled}
        className="sr-only" aria-describedby="poi-photos-help" onChange={event => {
          const selected = Array.from(event.target.files ?? []);
          event.target.value = '';
          if (selected.length) update({ retained, files: [...files, ...selected], replacements });
        }} />
      </label>
    </section>
  );
}
