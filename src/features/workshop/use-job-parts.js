import * as React from "react";
import { toast } from "@/components/ui/toaster";
import { saleQtyError } from "@/domain/partBills";
import { parseQty } from "@/domain/parts";

const TYPING = 700; // ms to wait while a quantity is being changed, so the stock history gets one entry

/**
 * The parts of a job card as rows for PartSearch and PartLineList. Every change is saved by itself:
 * it shows at once, and `save({ partId, quantity, underWarranty })` runs a moment later, one after the other.
 * `flush()` saves what is waiting; true when nothing wrong is left.
 */
export function useJobParts(card, parts, save) {
  const drafts = React.useRef({}); // partId -> { quantity (as typed), underWarranty }, until it is saved
  const timers = React.useRef({});
  const queue = React.useRef(Promise.resolve());
  const [, redraw] = React.useReducer((n) => n + 1, 0);
  const byId = React.useMemo(() => new Map(parts.map((p) => [p.id, p])), [parts]);

  // the latest props, for saves that run later
  const now = React.useRef();
  now.current = { card, byId, save };

  const check = (partId, quantity) => {
    const p = now.current.byId.get(partId);
    if (!p) return "";
    const saved = now.current.card.parts.find((l) => l.partId === partId);
    // what is on the job card has already left the stock
    return saleQtyError(quantity, { ...p, stock: Number((p.stock + (saved?.quantity ?? 0)).toFixed(2)) });
  };
  const send = (partId) => {
    clearTimeout(timers.current[partId]);
    delete timers.current[partId];
    queue.current = queue.current.then(async () => {
      const d = drafts.current[partId];
      if (!d || timers.current[partId]) return; // saved already, or changed again
      const unit = now.current.byId.get(partId)?.unit;
      try {
        await now.current.save({ partId, quantity: d.quantity === "0" ? 0 : parseQty(d.quantity, unit), underWarranty: d.underWarranty });
      } catch (err) {
        toast.error(err.message);
      }
      if (drafts.current[partId] === d) {
        delete drafts.current[partId];
        redraw();
      }
    });
  };
  const put = (partId, change, wait) => {
    const saved = now.current.card.parts.find((l) => l.partId === partId);
    const before = drafts.current[partId] ?? { quantity: saved ? String(saved.quantity) : "", underWarranty: saved?.underWarranty ?? false };
    const d = { ...before, ...change };
    drafts.current[partId] = d;
    clearTimeout(timers.current[partId]);
    delete timers.current[partId];
    if (d.quantity === "0" || !check(partId, d.quantity)) timers.current[partId] = setTimeout(() => send(partId), wait);
    redraw();
  };
  const flush = async () => {
    Object.keys(timers.current).forEach(send);
    await queue.current;
    return Object.keys(drafts.current).length === 0;
  };
  React.useEffect(() => () => { Object.keys(timers.current).forEach(send); }, []); // closing the job card saves too

  const ids = [...card.parts.map((l) => l.partId), ...Object.keys(drafts.current).filter((id) => !card.parts.some((l) => l.partId === id))];
  const rows = ids.flatMap((partId) => {
    const saved = card.parts.find((l) => l.partId === partId);
    const draft = drafts.current[partId];
    const listed = byId.get(partId);
    if (draft?.quantity === "0" || !listed) return [];
    const quantity = draft?.quantity ?? String(saved.quantity);
    const part = { ...listed, price: saved?.price ?? listed.price }; // the price of the day it was added
    return [{ partId, part, quantity, underWarranty: draft?.underWarranty ?? saved.underWarranty, qty: parseQty(quantity, part.unit), error: draft ? check(partId, quantity) : "" }];
  });
  return {
    rows,
    quantityOf: (partId) => rows.find((r) => r.partId === partId)?.quantity,
    add: (partId, quantity) => put(partId, { quantity, underWarranty: false }, 0),
    setQuantity: (partId, quantity) => put(partId, { quantity: quantity === "0" ? "" : quantity }, TYPING),
    setWarranty: (partId, underWarranty) => put(partId, { underWarranty }, 0),
    remove: (partId) => put(partId, { quantity: "0" }, 0),
    flush,
  };
}
