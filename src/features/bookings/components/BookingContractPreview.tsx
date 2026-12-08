'use client';

import { useEffect, useRef, useState } from 'react';

export function BookingContractPreview({ url }: { url: string }) {
  const pages = useRef<HTMLDivElement>(null);
  const [message, setMessage] = useState('Đang tải hợp đồng…');

  useEffect(() => {
    const container = pages.current;
    if (!container) return;
    const controller = new AbortController();
    let destroy: (() => void) | undefined;

    async function render(target: HTMLDivElement) {
      const [pdfjs, response] = await Promise.all([
        import('pdfjs-dist'),
        fetch(url, { signal: controller.signal }),
      ]);
      if (!response.ok) throw new Error('Preview unavailable');
      const { pdfBase64 } = await response.json();
      if (controller.signal.aborted) return;
      pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();
      const task = pdfjs.getDocument({ data: Uint8Array.from(atob(pdfBase64), (char) => char.charCodeAt(0)) });
      destroy = () => { void task.destroy(); };
      const pdf = await task.promise;
      for (let number = 1; number <= pdf.numPages; number++) {
        const page = await pdf.getPage(number);
        if (controller.signal.aborted) return;
        const viewport = page.getViewport({ scale: 1.5 });
        const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        canvas.className = 'mx-auto h-auto max-w-full bg-white shadow-sm';
        canvas.setAttribute('aria-label', `Trang ${number}`);
        await page.render({ canvas, viewport }).promise;
        if (controller.signal.aborted) return;
        target.append(canvas);
      }
      setMessage('');
    }

    void render(container).catch(() => {
      if (!controller.signal.aborted) setMessage('Không mở được hợp đồng. Đóng cửa sổ rồi thử lại.');
    });
    return () => { controller.abort(); destroy?.(); container.replaceChildren(); };
  }, [url]);

  return (
    <div className="max-h-[70dvh] overflow-auto rounded-lg bg-slate-100 p-3">
      {message && <p role="status" className="mb-3 text-sm">{message}</p>}
      <div ref={pages} className="space-y-3" />
    </div>
  );
}
