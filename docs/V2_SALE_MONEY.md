# DealerDesk version 2: money in bike sales (draft for approval)

Status: **draft, 23/12/2026.** It details decisions 17 and 18 in [V2_PLAN.md](V2_PLAN.md). Everything else here is a proposal until the owner approves it. Section 7 lists the open questions.

## 1. Price of a bike sale

| Amount | Notes |
|---|---|
| Ex-showroom price | Required |
| Insurance | Can be zero |
| Registration charges | Can be zero |
| Accessories | One total, can be zero |
| Discount | Taken off, can be zero |
| **On-road price** | Worked out by the app: the four amounts above less the discount |

**Finance sales** also keep the **down payment** and the **finance amount**. Together they must equal the on-road price.

Sale enters the amounts when the retail is recorded. The app does not keep a price list for bikes, so the amounts are typed for each sale.

## 2. Payments

Each payment is a **receipt**: number (per dealer, in sequence), date, amount, method (cash, UPI, card, bank transfer, cheque) and who paid (customer or financier). It can be printed or shared.

- **Booking advance:** Sale or Backoffice records it on the booking. It carries over to the sale at retail.
- **Everything after that:** Backoffice records it, including the financier's payment.
- **Balance due** = on-road price less receipts, plus refunds. Finance sales show the customer's balance and the financier's balance separately.
- A payment above the balance due is blocked once the sale has a price.

## 3. Correcting mistakes

- **Sale amounts:** Backoffice or Admin can change them after the retail is saved, with a reason. The activity log keeps the old and new amounts.
- **Receipts:** never edited or deleted. A wrong receipt is **cancelled** with a reason by Backoffice or Admin, keeps its number, and a new one is made.

## 4. Cancelled bookings

1. The booking is cancelled with a reason, as in version 1.
2. If an advance was paid, the booking goes to a **Refund pending** list for Backoffice.
3. Backoffice records the **refund** (date, amount, method). If the dealer keeps part of the advance, the amount kept and a reason are recorded.

## 5. Bikes returned by the customer

- Admin records the return, as in version 1. The sale's amounts and receipts stay as history.
- The balance due stops, and the sale goes to **Refund pending**. Backoffice records what was paid back, to the customer and the financier separately.
- When the bike is sold again, the new sale has its own amounts and receipts.

## 6. Screens and existing data

- **Sale panel:** a Price and payments section with the breakup, receipts and balance.
- **Accounts (new screen, Backoffice and Admin):** tabs for Balance due, Refund pending and Receipts.
- **Dashboard:** Balance due and Refund pending cards for Backoffice and Admin.
- **Who sees it:** Sale sees amounts and balances but only adds booking advances. Service sees none of it.
- **Version 1 sales** have no amounts. They show "Amounts not recorded" and are left out of balances and totals. Backoffice can add amounts later.

## 7. Open questions

1. **Handing over a bike with a balance due:** allow it, or block it until paid? *Suggested: allow it, with a warning, and list it under Balance due.*
2. **Exchange bikes:** does the dealer take old bikes in exchange? *Suggested: if yes, record the exchange value as one amount that reduces the balance, without adding the old bike to stock.*
3. **Purchase cost:** should the app keep what the dealer pays vendors for bikes and spares? *Suggested: not in version 2. It brings vendor payments and profit, which are a larger accounts module.*
