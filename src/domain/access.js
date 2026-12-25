// Who may do what (docs/V2_PLAN.md, section 4). No React, no Supabase.
// The database enforces the same table in role_can() (latest version: supabase/migrations/20261225000500_workshop.sql):
// change both together. This copy only decides which screens and buttons to show.

const ACCESS = Object.freeze({
  enquiries: ["admin", "sale", "backoffice"], // enquiries, follow-ups and customers
  bookings_view: ["admin", "sale", "backoffice"], // see bookings and sales
  bookings: ["admin", "sale"], // book, block, cancel, retail
  sale_details: ["admin", "sale", "backoffice"], // customer and nominee details of a sale
  receive_bikes: ["admin", "sale", "backoffice"], // receive bikes, and add their vendor
  paperwork: ["admin", "backoffice"], // insurance and registration
  service_calls: ["admin", "service", "backoffice"], // the service call list
  service_history: ["admin", "sale", "service", "backoffice"], // a bike's services and their calls
  catalogue: ["admin", "backoffice"], // makes, models, schedules, variants
  money_view: ["admin", "sale", "backoffice"], // see amounts, receipts and balances
  advances: ["admin", "sale", "backoffice"], // take a booking advance
  accounts: ["admin", "backoffice"], // every other payment, refunds, corrections, the Accounts screen
  parts_view: ["admin", "service", "backoffice"], // see parts, stock and prices
  parts_receive: ["admin", "service", "backoffice"], // receive parts, see receipts, reorder list
  parts_manage: ["admin", "backoffice"], // add, edit and hide parts
  parts_price: ["admin", "service", "backoffice"], // change selling prices
  parts_adjust: ["admin"], // adjust stock, cancel a receipt
  parts_sales_view: ["admin", "service", "backoffice"], // see parts bills
  parts_sell: ["admin", "service"], // make a parts bill, take parts back
  workshop_view: ["admin", "service", "backoffice"], // see job cards and their bills
  workshop: ["admin", "service"], // open, work on, deliver and cancel job cards
  workshop_reopen: ["admin"], // reopen a delivered job card
  settings: ["admin"], // logins, staff names, returns, activity log
});

/** May this role do this? Unknown actions are refused. */
export const roleCan = (role, action) => Boolean(ACCESS[action]?.includes(role));

/** Workshop and parts: hidden when Master has switched it off for the dealer (module_on() in the database). */
export const isWorkshopAction = (action) => /^(workshop|parts)(_|$)/.test(action);
