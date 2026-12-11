import { useEffect, useRef, useState } from 'react';

import { stayRequest, StayRequestError } from './stayApi';
import { errorText } from '@/lib/vietnameseText';

const PAGE_SIZE = 30;
type StayPageItem = { id: number } | { poiId: number };
function itemId(item: StayPageItem): number {
  return 'id' in item ? item.id : item.poiId;
}

interface Page<T> {
  path: string;
  items?: T[];
  cursor?: number;
  error?: string;
}

export function useStayPages<T extends StayPageItem>(path?: string, isDetail = false) {
  const [result, setResult] = useState<Page<T>>();
  const [loadingMore, setLoadingMore] = useState(false);
  const request = useRef<AbortController | null>(null);
  const paging = useRef(false);
  const [revision, setRevision] = useState(0);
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
        setResult({ path, items, cursor: !isDetail && items.length === PAGE_SIZE ? itemId(items[PAGE_SIZE - 1]) : undefined });
        setLoadingMore(false);
      })
      .catch((reason: Error) => {
        if (!controller.signal.aborted) {
          setResult({ path, error: errorText(reason, 'Không thể tải dữ liệu lưu trú. Vui lòng thử lại.') });
          setLoadingMore(false);
        }
      });
    return () => controller.abort();
  }, [path, isDetail, revision]);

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
          items: [...new Map([...(current.items ?? []), ...items].map((item) => [itemId(item), item])).values()],
          cursor: items.length === PAGE_SIZE ? itemId(items[PAGE_SIZE - 1]) : undefined,
        };
      });
    } catch (reason) {
      if (!controller.signal.aborted && reason instanceof Error) {
        const noAccess = reason instanceof StayRequestError && [401, 403, 404].includes(reason.status);
        setResult((current) => current?.path !== path ? current
          : noAccess ? { path, error: errorText(reason, 'Không thể tải dữ liệu lưu trú. Vui lòng thử lại.') }
            : { ...current, error: errorText(reason, 'Không thể tải dữ liệu lưu trú. Vui lòng thử lại.') });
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
      ? { ...current, items: current.items?.filter((item) => itemId(item) !== id) }
      : current);
  }

  function replace(updated: T) {
    setResult((current) => current && current.path === path
      ? { ...current, items: current.items?.map((item) => itemId(item) === itemId(updated) ? updated : item) }
      : current);
  }

  return { ...page, hasMore: page?.cursor !== undefined, loadingMore: !!page && loadingMore, loadMore, remove, replace,
    /** Loads the first page again; the current items stay on screen meanwhile. */
    reload: () => setRevision((value) => value + 1) };
}
