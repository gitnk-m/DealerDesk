import * as React from "react";
import { useEnquiries, useCustomers, dueState, todayISO } from "@/features/enquiries/queries";
import { useBookings, matchingStock } from "@/features/bookings/queries";
import { useVehicles } from "@/features/stock/queries";
import { useRetails } from "@/features/retail/queries";
import { useServices, callState, callDate } from "@/features/services/queries";
import { monthToDate } from "@/domain/analysis";

const PAPERWORK_ORDER = { insurance_pending: 0, registration_pending: 1 };

/**
 * Everything the dashboard shows, worked out from the lists the app already loads.
 * The lists hold only what the user may see: an executive's own customers, or the whole dealership for an admin.
 */
export function useDashboard() {
  const enquiries = useEnquiries();
  const bookings = useBookings();
  const vehicles = useVehicles();
  const sales = useRetails();
  const services = useServices();
  const customers = useCustomers(); // for the search only
  const queries = [enquiries, bookings, vehicles, sales, services, customers];
  const isLoading = queries.some((q) => q.isLoading);
  const failed = queries.find((q) => q.isError);

  const result = React.useMemo(() => {
    const today = todayISO();
    const enq = enquiries.data ?? [];
    const stock = vehicles.data ?? [];

    const followUps = enq
      .filter((e) => ["overdue", "today"].includes(dueState(e, today)))
      .sort((a, b) => a.nextFollowUpOn.localeCompare(b.nextFollowUpOn));
    const waiting = (bookings.data ?? [])
      .filter((b) => b.status === "needs_vehicle")
      .map((b) => ({ ...b, available: matchingStock(stock, b.variantId, b.colour).length }));
    const canBlock = waiting.filter((b) => b.available > 0).sort((a, b) => a.bookedOn.localeCompare(b.bookedOn));
    const paperwork = (sales.data ?? [])
      .filter((r) => r.status === "active" && r.paperworkStatus !== "complete")
      .sort((a, b) => PAPERWORK_ORDER[a.paperworkStatus] - PAPERWORK_ORDER[b.paperworkStatus] || a.retailDate.localeCompare(b.retailDate));
    const toCall = (services.data ?? [])
      .filter((s) => ["overdue", "due"].includes(callState(s, today)))
      .sort((a, b) => (callState(a, today) === "overdue" ? 0 : 1) - (callState(b, today) === "overdue" ? 0 : 1) || callDate(a).localeCompare(callDate(b)));

    const thisMonth = monthToDate(
      { enquiries: enq, bookings: bookings.data ?? [], sales: sales.data ?? [], services: services.data ?? [] },
      today
    );

    return {
      today,
      lists: { enquiries: enq, bookings: bookings.data ?? [], sales: sales.data ?? [], vehicles: stock },
      customers: customers.data ?? [],
      followUps,
      followUpsOverdue: followUps.filter((e) => dueState(e, today) === "overdue").length,
      waiting,
      canBlock,
      paperwork,
      insurancePending: paperwork.filter((r) => r.paperworkStatus === "insurance_pending").length,
      toCall,
      servicesOverdue: toCall.filter((s) => callState(s, today) === "overdue").length,
      thisMonth,
    };
  }, [enquiries.data, bookings.data, vehicles.data, sales.data, services.data, customers.data]);

  return { ...result, isLoading, error: failed?.error ?? null, refetch: () => queries.forEach((q) => q.refetch()) };
}
