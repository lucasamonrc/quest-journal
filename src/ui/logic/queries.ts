// Server state: TanStack Query hooks over the API client.
import { QueryClient, useQuery, useQueryClient } from "@tanstack/react-query";
import { type ApiError, api } from "../api/client";

// Every query fails with the client's ApiError.
declare module "@tanstack/react-query" {
  interface Register {
    defaultError: ApiError;
  }
}

export function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 10_000,
        retry: (count, error) => count < 2 && (error.status === 0 || error.status >= 500),
      },
    },
  });
}

const keys = {
  currentWeek: ["current-week"] as const,
  pages: ["pages"] as const,
  page: (date: string) => ["page", date] as const,
};

/** The current week's Sunday, as the server sees it (UTC). Rechecked every minute. */
export const useCurrentWeek = () =>
  useQuery({
    queryKey: keys.currentWeek,
    queryFn: api.getCurrentWeek,
    staleTime: 60_000,
    refetchInterval: 60_000,
  });

/** Every page's summary, newest first, for the index. */
export const usePages = () =>
  useQuery({
    queryKey: keys.pages,
    queryFn: async () => {
      const all = [];
      let cursor: string | undefined;
      // A single person writes one page a week; a few hundred pages is many years.
      for (let i = 0; i < 10; i++) {
        // oxlint-disable-next-line no-await-in-loop -- each page needs the previous cursor
        const res = await api.listPages(cursor);
        all.push(...res.data);
        if (!res.nextCursor) break;
        cursor = res.nextCursor;
      }
      return all;
    },
  });

/**
 * One week's page. The current week is opened with the idempotent `PUT` (which creates it
 * and runs the rollover if the cron hasn't yet); any other week is only read.
 */
export function usePage(date: string, isCurrent: boolean) {
  const qc = useQueryClient();
  return useQuery({
    queryKey: keys.page(date),
    queryFn: async () => {
      if (!isCurrent) return api.getPage(date);
      const page = await api.ensurePage(date);
      const index = qc.getQueryData<{ date: string }[]>(keys.pages);
      if (index && !index.some((p) => p.date === date)) {
        void qc.invalidateQueries({ queryKey: keys.pages });
      }
      return page;
    },
  });
}
