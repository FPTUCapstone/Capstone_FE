import { useEffect, useRef, useState } from 'react';

import { stayRequest, StayRequestError } from './stayApi';

const PAGE_SIZE = 30;

interface Page<T> {
  path: string;
  items?: T[];
  cursor?: number;
  error?: string;
}

export function useStayPages<T extends { id: number }>(path?: string, isDetail = false) {
  const [result, setResult] = useState<Page<T>>();
  const [loadingMore, setLoadingMore] = useState(false);
  const request = useRef<AbortController | null>(null);
  const paging = useRef(false);
  const page = result?.path === path ? result : undefined;

  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    request.current = controller;
    paging.current = false;
    stayRequest<T | T[]>(path, { signal: controller.signal })
      .then((data) => {
        if (controller.signal.aborted) return;
        const items = Array.isArray(data) ? data : [data];
        setResult({ path, items, cursor: !isDetail && items.length === PAGE_SIZE ? items.at(-1)?.id : undefined });
        setLoadingMore(false);
      })
      .catch((reason: Error) => {
        if (!controller.signal.aborted) {
          setResult({ path, error: reason.message });
          setLoadingMore(false);
        }
      });
    return () => controller.abort();
  }, [path, isDetail]);

  async function loadMore() {
    const controller = request.current;
    const cursor = page?.cursor;
    if (!path || !controller || controller.signal.aborted || !cursor || paging.current) return;
    paging.current = true;
    setLoadingMore(true);
    try {
      const items = await stayRequest<T[]>(`${path}${path.includes('?') ? '&' : '?'}beforeId=${cursor}`, {
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      setResult((current) => {
        if (current?.path !== path) return current;
        return {
          path,
          items: [...new Map([...(current.items ?? []), ...items].map((item) => [item.id, item])).values()],
          cursor: items.length === PAGE_SIZE ? items.at(-1)?.id : undefined,
        };
      });
    } catch (reason) {
      if (!controller.signal.aborted && reason instanceof Error) {
        const noAccess = reason instanceof StayRequestError && [401, 403, 404].includes(reason.status);
        setResult((current) => current?.path !== path ? current
          : noAccess ? { path, error: reason.message }
            : { ...current, error: reason.message });
      }
    } finally {
      if (!controller.signal.aborted) {
        paging.current = false;
        setLoadingMore(false);
      }
    }
  }

  function remove(id: number) {
    setResult((current) => current && current.path === path
      ? { ...current, items: current.items?.filter((item) => item.id !== id) }
      : current);
  }

  return { ...page, hasMore: page?.cursor !== undefined, loadingMore: !!page && loadingMore, loadMore, remove };
}
