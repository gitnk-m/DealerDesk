import { Link, useNavigate } from "react-router-dom";
import { ChevronRight, Phone } from "lucide-react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/typography";
import { Skeleton } from "@/components/ui/skeleton";

const SHOWN = 5;

/**
 * One group of today's work: up to five items, each opening its panel, with a call button.
 * items: [{ id, to, name, mobile, line, when }] — when is a node (a due label).
 */
export function WorkList({ title, icon: Icon, items, total, seeAllTo, empty, loading }) {
  const navigate = useNavigate();
  const count = total ?? items.length;
  return (
    <Card className="flex min-w-0 flex-col">
      <CardHeader className="items-center">
        <CardTitle className="flex items-center gap-2">
          {Icon && <Icon aria-hidden="true" className="size-4 text-muted-foreground" />}
          {title}
          {!loading && <span className="text-sm font-normal text-muted-foreground">({count})</span>}
        </CardTitle>
        {!loading && count > 0 && (
          <Link to={seeAllTo} className="-my-2 flex min-h-10 items-center px-1 text-[13px] font-medium text-brand-orange-deep underline-offset-4 hover:underline">
            See all<span className="sr-only">: {title}</span>
          </Link>
        )}
      </CardHeader>
      <CardContent className="pt-2">
        {loading ? (
          <Skeleton className="h-20 w-full" />
        ) : items.length === 0 ? (
          <Text variant="small" tone="muted" className="py-3">{empty}</Text>
        ) : (
          <ul>
            {items.slice(0, SHOWN).map((it) => (
              <li key={it.id} className="flex items-center gap-2 border-b last:border-b-0">
                <button
                  type="button"
                  onClick={() => navigate(it.to)}
                  className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-md px-2 py-2.5 text-left hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="truncate text-sm font-semibold">{it.name}</span>
                    <span className="truncate text-[13px] text-muted-foreground">{it.line}</span>
                    {it.when}
                  </span>
                  <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                </button>
                {it.mobile && (
                  <Button asChild variant="outline" size="icon" className="shrink-0">
                    <a href={`tel:+91${it.mobile}`} aria-label={`Call ${it.name}`}>
                      <Phone aria-hidden="true" />
                    </a>
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
        {!loading && items.length > SHOWN && (
          <Text variant="small" tone="muted" className="pt-2">and {items.length - SHOWN} more</Text>
        )}
      </CardContent>
    </Card>
  );
}
