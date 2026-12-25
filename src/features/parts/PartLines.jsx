import * as React from "react";
import { ArrowLeft, Minus, Plus, Trash2 } from "lucide-react";
import { DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogClose } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox, CheckboxField } from "@/components/ui/checkbox";
import { MoneyInput, SearchInput } from "@/components/ui/input";
import { Text } from "@/components/ui/typography";
import { formatQty, parsePrice, parseQty, searchParts } from "@/domain/parts";
import { useIsPhone } from "@/lib/use-media-query";
import { cn, formatINR } from "@/lib/utils";

const MAX_RESULTS = 8;
const qtyId = (partId) => `part-qty-${partId}`;
const priceId = (partId) => `part-price-${partId}`;
const focusBox = (id) =>
  requestAnimationFrame(() => {
    const el = document.getElementById(id);
    el?.focus();
    el?.select();
  });

/**
 * The parts of a bill or delivery: [{ partId, quantity, price (both as typed) }], each part once.
 * A row's price is the part's own until another one is typed.
 * `check(quantity, part)` gives the message for a wrong quantity, or "".
 */
export function usePartLines(parts, check) {
  const [lines, setLines] = React.useState([]);
  const [checked, setChecked] = React.useState(false); // empty quantities are only marked after Save or Next
  const byId = React.useMemo(() => new Map(parts.map((p) => [p.id, p])), [parts]);
  const rows = lines.map((l) => {
    const part = byId.get(l.partId);
    const price = l.price ?? String(part?.price ?? "");
    return {
      ...l, part, price,
      qty: part ? parseQty(l.quantity, part.unit) : null,
      error: part && (l.quantity !== "" || checked) ? check(l.quantity, part) : "",
      newPrice: part && parsePrice(price) !== part.price ? parsePrice(price) : null,
      priceError: part && !parsePrice(price) ? "Enter the price in whole rupees." : "",
    };
  });
  return {
    rows,
    quantityOf: (partId) => lines.find((l) => l.partId === partId)?.quantity,
    add: (partId, quantity = "") => setLines((ls) => (ls.some((l) => l.partId === partId) ? ls : [...ls, { partId, quantity }])),
    setQuantity: (partId, quantity) => setLines((ls) => ls.map((l) => (l.partId === partId ? { ...l, quantity } : l))),
    setPrice: (partId, price) => setLines((ls) => ls.map((l) => (l.partId === partId ? { ...l, price } : l))),
    remove: (partId) => setLines((ls) => ls.filter((l) => l.partId !== partId)),
    /** Marks every wrong quantity or price and moves to the first one. true when all are right. */
    validate: () => {
      setChecked(true);
      const bad = rows.find((r) => !r.part || check(r.quantity, r.part) || r.priceError);
      if (bad) focusBox(bad.part && !check(bad.quantity, bad.part) ? priceId(bad.partId) : qtyId(bad.partId));
      return !bad;
    },
  };
}

/** One more, or one less, of a typed quantity. null when nothing would be left. */
function stepped(row, by) {
  const next = Number(((row.qty ?? 0) + by).toFixed(2));
  return next > 0 ? String(next) : null;
}

/**
 * Search box that adds parts to the list: type, Enter, next part.
 * `counter`: at the counter a part is added with quantity 1, and once more adds one; parts that are out of stock
 * can't be picked. Otherwise (a delivery) the quantity is typed next.
 */
export const PartSearch = React.forwardRef(({ id, parts, lines, counter = false, emptyText, error }, ref) => {
  const [text, setText] = React.useState("");
  const [open, setOpen] = React.useState(false);
  const [active, setActive] = React.useState(0);
  const found = React.useMemo(() => searchParts(parts, text), [parts, text]);
  const shown = found.slice(0, MAX_RESULTS);
  const showing = open && text.trim() !== "";
  const blocked = (p) => counter && p.stock <= 0;

  function pick(p) {
    if (!p || blocked(p)) return;
    const row = lines.rows.find((r) => r.partId === p.id);
    if (!row) lines.add(p.id, counter ? (p.stock < 1 ? String(p.stock) : "1") : "");
    else if (counter) lines.setQuantity(p.id, stepped(row, 1));
    setText("");
    setOpen(false);
    if (!counter) focusBox(qtyId(p.id));
    else requestAnimationFrame(() => document.getElementById(qtyId(p.id))?.closest("li")?.scrollIntoView({ block: "nearest" }));
  }

  function onKeyDown(e) {
    if (e.key === "Enter") {
      e.preventDefault(); // never saves the form
      if (showing) pick(shown[active]);
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!showing) setOpen(true);
      else if (shown.length) setActive((a) => (a + (e.key === "ArrowDown" ? 1 : shown.length - 1)) % shown.length);
    }
  }

  return (
    <div className="relative">
      <SearchInput
        ref={ref} id={id} type="text" role="combobox" aria-label="Add a part" aria-expanded={showing} aria-controls={`${id}-list`} aria-autocomplete="list"
        aria-activedescendant={showing && shown[active] ? `${id}-${shown[active].id}` : undefined}
        aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : undefined}
        placeholder="Add a part: number or name…" autoComplete="off" spellCheck={false} value={text}
        onChange={(e) => { setText(e.target.value); setOpen(true); setActive(0); }}
        onKeyDown={onKeyDown} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)}
      />
      {error && <Text id={`${id}-error`} role="alert" variant="small" tone="danger" className="mt-1.5">{error}</Text>}
      {showing && (
        // mousedown would take the focus from the box and close the list before the click
        <div className="absolute inset-x-0 top-11 z-20 max-h-80 overflow-y-auto rounded-md border bg-card p-1 shadow-md" onMouseDown={(e) => e.preventDefault()}>
          <ul id={`${id}-list`} role="listbox" aria-label="Matching parts">
            {shown.map((p, i) => {
              const on = lines.quantityOf(p.id);
              return (
                <li
                  key={p.id} id={`${id}-${p.id}`} role="option" aria-selected={i === active} aria-disabled={blocked(p) || undefined}
                  onClick={() => pick(p)} onMouseMove={() => setActive(i)}
                  className={cn("flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-md px-3 py-1.5 text-sm", i === active && "bg-accent text-accent-foreground", blocked(p) && "cursor-not-allowed opacity-60")}
                >
                  <span className="flex min-w-0 flex-col sm:flex-row sm:items-baseline sm:gap-2">
                    <span className="font-medium">{p.name}</span>
                    <span className="font-mono text-xs text-muted-foreground">{p.partNo}</span>
                  </span>
                  <span className="flex shrink-0 items-baseline gap-3">
                    <span className="text-xs text-muted-foreground">
                      {blocked(p) ? "Out of stock" : on !== undefined ? `On the list${on ? `: ${on}` : ""}` : `${formatQty(p.stock, p.unit)} in stock`}
                    </span>
                    {counter && <span className="font-semibold tabular-nums">{formatINR(p.price)}</span>}
                  </span>
                </li>
              );
            })}
          </ul>
          {!shown.length && <Text variant="small" tone="muted" className="px-3 py-2">{emptyText}</Text>}
          {found.length > MAX_RESULTS && <Text variant="small" tone="muted" className="px-3 py-2">{found.length - MAX_RESULTS} more. Type more to narrow it down.</Text>}
        </div>
      )}
    </div>
  );
});
PartSearch.displayName = "PartSearch";

/**
 * The rows. `amountOf(row)` adds price and amount columns; `editPrice` adds a box to correct the selling price.
 * `warranty` adds a tick to each row that makes it free (lines.setWarranty).
 * Enter goes from the quantity to the price (when it can be typed) and then back to the search box.
 */
export function PartLineList({ lines, searchRef, amountOf, editPrice = false, warranty = false, emptyText }) {
  const listRef = React.useRef(null);
  const cols = amountOf && warranty ? "md:grid-cols-[1.5rem_1fr_5rem_8rem_5rem_5.5rem_2.25rem]" : amountOf ? "md:grid-cols-[1.5rem_1fr_5rem_8rem_5.5rem_2.25rem]" : editPrice ? "md:grid-cols-[1.5rem_1fr_8rem_9rem_2.25rem]" : "md:grid-cols-[1.5rem_1fr_8rem_2.25rem]";
  const onEnter = (go) => (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault(); // never saves the form
    go();
  };
  const remove = (partId) => {
    lines.remove(partId);
    listRef.current?.focus();
  };
  if (!lines.rows.length) {
    return <div className="flex flex-1 items-center justify-center rounded-md border border-dashed p-6 text-center"><Text variant="small" tone="muted">{emptyText}</Text></div>;
  }
  return (
    <div className="flex min-h-0 flex-col overflow-hidden max-md:-mx-4 max-md:border-t md:rounded-md md:border">
      <div aria-hidden="true" className={cn("hidden h-9 shrink-0 items-center gap-3 bg-muted px-3 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase md:grid", cols)}>
        <span>#</span><span>Part</span>{amountOf && <span className="text-right">Price</span>}<span className="text-center">Quantity</span>{warranty && <span className="text-center leading-tight">Under warranty</span>}{amountOf && <span className="text-right">Amount</span>}{editPrice && <span>Selling price</span>}<span />
      </div>
      <ol ref={listRef} tabIndex={-1} aria-label="Parts" className="min-h-0 overflow-y-auto outline-none">
        {lines.rows.map((r, i) => {
          const { part: p } = r;
          if (!p) return null;
          const change = (by) => {
            const next = stepped(r, by);
            if (next === null) remove(r.partId);
            else lines.setQuantity(r.partId, next);
          };
          return (
            <li key={r.partId} className={cn("border-b px-4 py-1.5 last:border-b-0 md:px-3", (r.error || (editPrice && r.priceError)) && "bg-destructive/10")}>
              <div className={cn("grid min-h-11 items-center gap-3 md:min-h-9", amountOf ? "grid-cols-[1fr_8rem_4.25rem]" : editPrice ? "grid-cols-[1fr_1fr] max-md:gap-y-1.5" : "grid-cols-[1fr_8rem]", cols)}>
                <span className="text-sm text-muted-foreground tabular-nums max-md:hidden">{i + 1}</span>
                <span className={cn("flex min-w-0 flex-col", editPrice && "max-md:col-span-2")}>
                  <span className="truncate text-sm font-medium">{p.name}</span>
                  <span className="truncate text-xs text-muted-foreground">
                    <span className="font-mono max-md:hidden">{p.partNo} · </span>
                    {amountOf && <span className="md:hidden">{formatINR(p.price)} · </span>}
                    {Number(p.stock).toLocaleString("en-IN")} in stock
                  </span>
                </span>
                {amountOf && <span className="text-right text-sm text-muted-foreground tabular-nums max-md:hidden">{formatINR(p.price)}</span>}
                <span className={cn("flex h-9 items-stretch overflow-hidden rounded-md border border-input bg-card focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-ring", r.error && "border-destructive")}>
                  <button type="button" tabIndex={-1} aria-label={`One less ${p.name}`} onClick={() => change(-1)} className="flex w-9 shrink-0 cursor-pointer items-center justify-center hover:bg-accent"><Minus aria-hidden="true" className="size-3.5" /></button>
                  <input
                    id={qtyId(r.partId)} value={r.quantity} aria-label={`Quantity of ${p.name}, in ${p.unit}s`} aria-invalid={r.error ? true : undefined} aria-describedby={r.error ? `${qtyId(r.partId)}-error` : undefined}
                    inputMode={p.unit === "litre" ? "decimal" : "numeric"} maxLength={9} autoComplete="off"
                    className="w-full min-w-0 border-x bg-transparent text-center text-sm font-semibold tabular-nums outline-none"
                    onFocus={(e) => e.target.select()} onChange={(e) => lines.setQuantity(r.partId, e.target.value.trim())}
                    onKeyDown={onEnter(() => (editPrice ? focusBox(priceId(r.partId)) : searchRef.current?.focus()))}
                  />
                  <button type="button" tabIndex={-1} aria-label={`One more ${p.name}`} onClick={() => change(1)} className="flex w-9 shrink-0 cursor-pointer items-center justify-center hover:bg-accent"><Plus aria-hidden="true" className="size-3.5" /></button>
                </span>
                {warranty && <span className="flex justify-center max-md:hidden"><Checkbox aria-label={`${p.name} under warranty`} checked={r.underWarranty} onCheckedChange={(on) => lines.setWarranty(r.partId, on === true)} /></span>}
                {amountOf && <span className="text-right text-sm font-semibold tabular-nums">{r.qty ? formatINR(amountOf(r)) : "—"}</span>}
                {editPrice && (
                  <MoneyInput
                    id={priceId(r.partId)} value={r.price} onChange={(price) => lines.setPrice(r.partId, price)} maxLength={9} className="h-9"
                    aria-label={`Selling price of ${p.name}, for one ${p.unit}`} aria-invalid={r.priceError ? true : undefined} aria-describedby={`${priceId(r.partId)}-note`}
                    onFocus={(e) => e.target.select()} onKeyDown={onEnter(() => searchRef.current?.focus())}
                  />
                )}
                <Button type="button" variant="ghost" size="icon" className="size-9 max-md:hidden" aria-label={`Remove ${p.name}`} onClick={() => remove(r.partId)}><Trash2 aria-hidden="true" /></Button>
              </div>
              {warranty && <CheckboxField className="md:hidden" label="Under warranty" checked={r.underWarranty} onCheckedChange={(on) => lines.setWarranty(r.partId, on === true)} />}
              {r.error && <Text id={`${qtyId(r.partId)}-error`} role="alert" variant="small" tone="danger" className="pb-1 text-right text-xs font-medium md:pr-12">{r.error}</Text>}
              {editPrice && (r.priceError || r.newPrice) && (
                <Text id={`${priceId(r.partId)}-note`} role={r.priceError ? "alert" : undefined} variant="small" tone={r.priceError ? "danger" : "muted"} className="pb-1 text-right text-xs font-medium md:pr-12">
                  {r.priceError || `New price. Was ${formatINR(p.price)}`}
                </Text>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** For a dialog with a PartSearch: Esc closes the search results before it closes the dialog. */
export function closeResultsFirst(e) {
  const box = document.activeElement;
  if (box?.getAttribute("role") !== "combobox" || box.getAttribute("aria-expanded") !== "true") return;
  e.preventDefault();
  box.blur();
  requestAnimationFrame(() => document.querySelector("[role=dialog]")?.focus());
}

/**
 * The form around them. Wider screens: parts on the left, details and total on the right. Phones: two steps.
 * `list`: search and rows. `details`: the other fields. `summary`: what always stays in view above the button.
 * `onNext()` checks the parts and `onSave()` saves; onNext returns true to go on.
 */
export function PartLinesForm({ title, description, list, details, summary, nextLabel, saveLabel, saving, dirty, onNext, onSave }) {
  const phone = useIsPhone();
  const [step, setStep] = React.useState("parts");
  async function submit(e) {
    e.preventDefault();
    e.stopPropagation();
    if (!onNext()) return setStep("parts");
    if (phone && step === "parts") return setStep("details");
    await onSave();
  }
  // With parts on the list, only Cancel or the X closes the form.
  const onEscapeKeyDown = (e) => {
    closeResultsFirst(e);
    if (dirty || saving) e.preventDefault();
  };
  return (
    <DialogContent
      size="xl" onEscapeKeyDown={onEscapeKeyDown} onInteractOutside={(e) => (dirty || saving) && e.preventDefault()}
      className="h-[min(50rem,calc(100dvh-2rem))] overflow-hidden max-md:h-dvh max-md:max-h-dvh max-md:w-screen max-md:max-w-none max-md:rounded-none max-md:border-0"
    >
      <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
        <DialogHeader className="max-md:px-4 max-md:pt-4 md:border-b">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className="max-md:sr-only">{description}</DialogDescription>
        </DialogHeader>
        <div className="flex min-h-0 flex-1 flex-col md:grid md:grid-cols-[1fr_20rem]">
          <div className={cn("flex min-h-0 flex-1 flex-col gap-3 px-4 md:px-5 md:py-4", step !== "parts" && "max-md:hidden")}>{list}</div>
          <div className={cn("flex min-h-0 flex-col md:border-l md:bg-muted/50", step === "details" && "max-md:flex-1")}>
            <div className={cn("flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 py-2 md:px-5 md:py-4", step !== "details" && "max-md:hidden")}>{details}</div>
            <div className="flex shrink-0 flex-col gap-3 border-t px-4 pt-3 pb-4 md:px-5">
              {summary}
              <Button type="submit" loading={saving}>{phone && step === "parts" ? nextLabel : saveLabel}</Button>
              {phone && step === "details" ? (
                <Button type="button" variant="ghost" disabled={saving} onClick={() => setStep("parts")}><ArrowLeft aria-hidden="true" />Back to the parts</Button>
              ) : (
                <DialogClose asChild><Button type="button" variant="ghost" className="max-md:hidden" disabled={saving}>Cancel</Button></DialogClose>
              )}
            </div>
          </div>
        </div>
      </form>
    </DialogContent>
  );
}
