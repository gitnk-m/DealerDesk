import * as React from "react";
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { data } from "@/data";
import { normalise, SEARCH_MIN } from "@/domain/search";

/** The Admin's figures. While another period loads, the earlier one stays on screen. */
export const useAdminDashboard = (months) =>
  useQuery({ queryKey: ["dashboard", "admin", months], queryFn: () => data.dashboard.admin(months), placeholderData: keepPreviousData });

const PAUSE = 300; // ms without typing before asking

/** Asks the database for what is typed: { result, loading, error }. result has the shape of search() in src/domain/search.js. */
export function useDashboardSearch(text, enabled) {
  const q = normalise(text);
  const tooShort = q.length < SEARCH_MIN;
  const [asked, setAsked] = React.useState("");
  React.useEffect(() => {
    const t = setTimeout(() => setAsked(q), PAUSE);
    return () => clearTimeout(t);
  }, [q]);
  const ready = enabled && !tooShort && asked === q;
  const found = useQuery({ queryKey: ["dashboard", "search", q], queryFn: () => data.dashboard.search(q), enabled: ready });
  const result = { tooShort, customers: [], bikes: [], more: false, ...(ready ? found.data : null) };
  return { result, loading: !tooShort && (!ready || found.isPending) && !found.isError, error: ready ? found.error : null };
}
