import * as React from "react";
import { Link } from "react-router-dom";
import { Bike, User } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { SearchInput } from "@/components/ui/input";
import { StatusBadge } from "@/components/ui/status-badge";
import { Mono, Text } from "@/components/ui/typography";
import { formatMobile } from "@/lib/utils";
import { useDashboardSearch } from "./queries";
import { search, SEARCH_MIN, normalise } from "@/domain/search";

const bikeName = (v, s) =>
  v ? [v.manufacturerName, v.modelName, v.variantName].filter(Boolean).join(" ") + (v.colour ? ` · ${v.colour}` : "") : s?.modelName ?? "";

/**
 * Find a customer by mobile, or a bike by registration or (part of its) chassis number.
 * lists: { customers, vehicles, sales } the page has already loaded. Without them the database is asked (the Admin's dashboard).
 */
export function DashboardSearch({ lists = null, loading: listsLoading = false }) {
  const [query, setQuery] = React.useState("");
  const deferred = React.useDeferredValue(query);
  const local = React.useMemo(() => (lists ? search(deferred, lists) : null), [deferred, lists]);
  const remote = useDashboardSearch(query, !lists);
  const result = local ?? remote.result;
  const loading = lists ? listsLoading : remote.loading;
  const typed = normalise(query).length;
  const none = !result.tooShort && result.customers.length === 0 && result.bikes.length === 0;

  return (
    <section aria-label="Search" className="flex flex-col gap-2">
      <SearchInput
        aria-label="Search by mobile, registration or chassis number"
        placeholder="Search mobile, registration or chassis no."
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && setQuery("")}
        autoComplete="off"
        spellCheck={false}
        className="h-11 bg-card"
      />
      <div aria-live="polite">
        {typed > 0 && result.tooShort && (
          <Text variant="small" tone="muted" className="px-1">Type at least {SEARCH_MIN} letters or digits ({typed} so far).</Text>
        )}
        {!result.tooShort && (
          <Card>
            <CardContent className="flex flex-col gap-3 py-3">
              {!lists && remote.error ? (
                <Text variant="small" className="text-destructive">{remote.error.message}</Text>
              ) : loading ? (
                <Text variant="small" tone="muted">Loading…</Text>
              ) : none ? (
                <Text variant="small" tone="muted">Nothing matches "{query.trim()}". Check the number, or try more characters.</Text>
              ) : (
                <>
                  {result.customers.length > 0 && (
                    <ResultGroup title="Customers">
                      {result.customers.map(({ customer: c, field, sales: bought }) => (
                        <ResultLink key={c.id} to={`/customers?open=${c.id}`} icon={User}>
                          <span className="font-semibold">{c.name}</span>
                          <span className="text-[13px] text-muted-foreground">
                            {formatMobile(field === "mobile" ? c.mobile : c.altMobile)}
                            {field === "second mobile" && " (second mobile)"}
                            {bought.length > 0 && ` · ${bought.map((s) => s.modelName).join(", ")}`}
                          </span>
                        </ResultLink>
                      ))}
                    </ResultGroup>
                  )}
                  {result.bikes.length > 0 && (
                    <ResultGroup title="Bikes">
                      {result.bikes.map(({ vehicle: v, sale: s }) => (
                        <ResultLink
                          key={v?.id ?? s.id}
                          to={s ? `/bookings?sale=${s.id}` : `/stock?tab=all&open=${v.id}`}
                          icon={Bike}
                          badge={s ? <StatusBadge type="sale" status={s.status} /> : <StatusBadge type="vehicle" status={v.status} />}
                        >
                          <span className="font-semibold">{bikeName(v, s)}</span>
                          <span className="flex flex-wrap gap-x-2 text-[13px] text-muted-foreground">
                            <Mono>{v?.chassisNo ?? s.chassisNo}</Mono>
                            {s?.registrationNo && <Mono>{s.registrationNo}</Mono>}
                            {s && <span>{s.customerName}</span>}
                          </span>
                        </ResultLink>
                      ))}
                    </ResultGroup>
                  )}
                  {result.more && <Text variant="small" tone="muted">Showing the first 10 of each. Type more characters to narrow it down.</Text>}
                </>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </section>
  );
}

function ResultGroup({ title, children }) {
  return (
    <div className="flex flex-col gap-1">
      <h3 className="px-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">{title}</h3>
      <ul className="flex flex-col">{children}</ul>
    </div>
  );
}

function ResultLink({ to, icon: Icon, badge, children }) {
  return (
    <li>
      <Link
        to={to}
        className="flex min-h-12 items-center gap-3 rounded-md px-2 py-2 hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
      >
        <Icon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">{children}</span>
        {badge}
      </Link>
    </li>
  );
}
