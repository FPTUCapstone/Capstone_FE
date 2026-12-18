'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Thread } from './useMessenger';
import { uploadChatImage, chatImageContent } from './ChatImage';

function Preview({ file }: { file: File }) {
  const imageRef = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const preview = URL.createObjectURL(file);
    if (imageRef.current) imageRef.current.src = preview;
    return () => URL.revokeObjectURL(preview);
  }, [file]);
  // eslint-disable-next-line @next/next/no-img-element
  return <img ref={imageRef} alt={file.name} className="size-16 rounded-lg object-contain" />;
}

export function ChatImageComposer({ thread, disabled, send, composer }: {
  thread: Thread;
  disabled: boolean;
  send: (content: string) => Promise<boolean>;
  composer: (picker: ReactNode, preview: ReactNode, sendImages: (() => Promise<void>) | null, busy: boolean) => ReactNode;
}) {
  const [files, setFiles] = useState<File[]>([]);
  const [message, setMessage] = useState('');
  const [uploaded, setUploaded] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!files.length || busy || disabled) return;
    setBusy(true);
    setMessage('');
    try {
      const ids = uploaded.length ? uploaded : await uploadChatImage(thread, files);
      setUploaded(ids);
      if (!await send(chatImageContent(ids))) throw new Error();
      setFiles([]);
      setUploaded([]);
    } catch {
      setMessage('Không gửi được ảnh. Vui lòng thử lại.');
    } finally { setBusy(false); }
  };

  const picker =
    <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-brand-teal hover:bg-brand-lightTeal">
      <span className="material-symbols-outlined" aria-hidden="true">image</span>
      <input aria-label="Chọn ảnh" type="file" multiple accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={disabled || busy} onChange={event => {
        const added = Array.from(event.currentTarget.files ?? []);
        const selected = [...files, ...added];
        event.currentTarget.value = '';
        if (!added.length) return;
        if (selected.length > 5 || selected.reduce((bytes, file) => bytes + file.size, 0) > 6 * 1024 * 1024 || selected.some(file => !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || !file.size || file.size > 2 * 1024 * 1024)) {
          setMessage('Chọn tối đa 5 ảnh JPEG, PNG hoặc WebP, mỗi ảnh tối đa 2 MB và cả lượt gửi 6 MB.');
          return;
        }
        setUploaded([]);
        setMessage('');
        setFiles(selected);
      }} />
    </label>;
  const preview = !!files.length && <div className="px-2 pt-2">
      <div className="flex flex-wrap gap-2">
        {files.map((file, index) => <div className="relative" key={index}>
          <Preview file={file} />
          <button type="button" disabled={busy} aria-label={'Bỏ ảnh ' + (index + 1)} onClick={() => {
            setFiles(files.filter((_, i) => i !== index));
            setUploaded(uploaded.filter((_, i) => i !== index));
            setMessage('');
          }} className="absolute right-0 top-0 grid size-6 place-items-center rounded-full bg-brand-navy text-white">×</button>
        </div>)}
      </div>
    </div>;
  return <>
    {composer(picker, preview, files.length ? submit : null, busy)}
    {message && <p role="alert" className="text-red-700">{message}</p>}
  </>;
}