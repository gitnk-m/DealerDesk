# DealerDesk: business workflow (draft for approval)

Status: **draft, December 2026.** This covers *what happens in the business* and who does it. Screen-by-screen app flow comes next, once this is approved.

---

## 1. Who uses DealerDesk

DealerDesk is sold to dealers on a **yearly subscription**. Each dealer is a separate account (tenant), and one dealer never sees another dealer's data.

| Role | Who | Can do |
| --- | --- | --- |
| **Master** | Us (DealerDesk / Trulle Tech) | Create and manage dealer accounts, the subscription (plan, start and end dates, renew, suspend) and each dealer's first Admin. Sees usage per dealer. |
| **Admin** | Dealer owner or manager | Everything inside their dealership: vehicle catalogue and service schedules, stock, users (add and disable Executives), all enquiries, bookings, retails and services, reports, and cancellations. |
| **Executive** | Dealer sales or service staff | Create customers and enquiries, log follow-ups, make bookings, block vehicles, record retail, upload insurance and registration, and log service follow-ups. Cannot manage users or the catalogue, delete records or cancel a retail. |

### Subscription lifecycle (Master side)
```
Trial / Active → Expiring (reminders 30, 15, 7 days before) → Grace (read-only, 7 days) → Suspended (login blocked) → Renewed → Active
```

---

## 2. Vehicle catalogue (set up by Admin)

```
Manufacturer → Model → Variant
```
- **Manufacturer:** for example, any OEM the dealer sells. A dealer can sell several brands.
- **Model:** belongs to one manufacturer. **Creating a model asks for its service schedule** (see section 7).
- **Variant:** belongs to a model, for example Drum / Disc / Connected.
- **Colour is NOT part of the catalogue.** It is typed in when a vehicle is received. The app suggests colours already used for that variant, so the same variant can arrive in any number of colours without setting them up first.

---

## 3. Vehicle stock

Each physical vehicle is one record: **chassis no., engine no., manufacturer / model / variant, colour, received date**.

```
In stock → Blocked (held for a booking) → Retailed (sold)
            ↑            │
            └────────────┘  booking cancelled → back to In stock
```

When a vehicle is added to stock, the app checks for bookings in **Needs vehicle** with the same variant and colour and **notifies** the user, so they can block it right away (see section 5).

---

## 4. Customer and enquiry

1. **Create customer:** name, mobile (unique per dealer, so a repeat customer is found, not duplicated), address and optional details.
2. **Create enquiry** for that customer: interested model / variant / colour, source (walk-in, phone, referral and so on), assigned Executive, and **next follow-up date**.
3. **Log follow-ups:** each call or visit adds a log entry (date, note, outcome) and sets the next follow-up date. The follow-up list shows what is due today and what is overdue.
4. An enquiry ends in one of these:
   - **Booked:** continue to section 5
   - **Lost:** with a reason (bought elsewhere, price, postponed, and so on)

```
Open ──follow-up──▶ Open ──▶ Booked
                       └────▶ Lost (reason)
```

---

## 5. Booking

Created from an enquiry: **variant + colour wanted, booking amount (advance), booking date, expected delivery date**.

When the booking is saved, the app checks stock for an **In stock** vehicle of that variant and colour:
- **Available:** the user picks the chassis and **blocks** it. Booking status becomes **Vehicle blocked**.
- **Not available:** booking status becomes **Needs vehicle**. When a matching vehicle is added to stock, the app notifies the user to block it.

```mermaid
stateDiagram-v2
    [*] --> NeedsVehicle: no matching stock
    [*] --> VehicleBlocked: matching stock blocked
    NeedsVehicle --> VehicleBlocked: matching vehicle received and blocked
    VehicleBlocked --> Retailed: retail recorded
    NeedsVehicle --> Cancelled
    VehicleBlocked --> Cancelled: vehicle released to stock
    Retailed --> [*]
```

---

## 6. Retail, then insurance, then registration

1. **Retail:** record invoice no., invoice date and amount. The vehicle becomes **Retailed** and is **added to the customer's profile** ("My vehicles").
2. **Insurance pending:** the app keeps notifying until insurance details are uploaded (insurer, policy no., start date, policy document).
3. **Registration pending:** once insurance is in, the app keeps notifying until the **registration number** is entered, with an optional RC copy.
4. When both are done, the vehicle's paperwork is complete.

```
Retailed → Insurance pending → Registration pending → Paperwork complete
```

---

## 7. Service schedule and service follow-up

### Service schedule set on the model
When an Admin creates a model, they enter its service schedule as a list. For example:

| # | Service | Due after (days from retail) | Or after (km) | Type |
| --- | --- | --- | --- | --- |
| 1 | 1st service | 30 | 750 | Free |
| 2 | 2nd service | 180 | 5,000 | Free |
| 3 | 3rd service | 365 | 10,000 | Free |
| 4 | Periodic | every 180 after that | every 5,000 | Paid |

### After retail
- The app **generates that vehicle's services** from its model's schedule, with **due date = retail date + days**.
- Each service is **Upcoming**. From *X days before due* (Admin setting, for example 7) it becomes **Due**, then **Overdue** after the due date.
- Due and overdue services appear in the **service follow-up list**. Each call is logged (date, note, outcome, next follow-up date), the same way as enquiry follow-ups.
- The service ends as **Done** (date, km reading) or **Skipped / Not reachable** (reason).

```
Upcoming → Due (reminder window) → Overdue
              └──────────┴──────▶ Done (date, km) / Skipped (reason)
```

---

## 8. Notifications (in the app)

A bell icon and dashboard lists, worked out from dates and statuses:

| Notification | Goes to |
| --- | --- |
| Enquiry follow-up due today or overdue | Assigned Executive, plus Admin |
| Matching vehicle received for a *Needs vehicle* booking | Booking's Executive, plus Admin |
| Insurance pending after retail | Retail's Executive, plus Admin |
| Registration no. pending after insurance | Retail's Executive, plus Admin |
| Service due or overdue | Admin, plus assigned Executive |
| Subscription expiring | Dealer Admin, plus Master |

SMS, WhatsApp and push notifications to staff or customers can come later.

---

## 9. End-to-end at a glance

```mermaid
flowchart LR
    C[Customer] --> E[Enquiry + follow-ups]
    E -->|Lost| L[Closed: lost]
    E -->|Booked| B{Matching vehicle in stock?}
    B -->|Yes| VB[Block vehicle]
    B -->|No| NV[Needs vehicle] -->|vehicle received| VB
    VB --> R[Retail: added to customer profile]
    R --> I[Insurance details] --> RN[Registration no.]
    R --> S[Service schedule from model] --> SF[Service follow-ups]
```

---

## 10. Questions before approval
1. **Catalogue ownership:** does each dealer build their own catalogue (recommended for v1), or does Master keep one shared catalogue that all dealers pick from?
2. **Executive visibility:** do Executives see only their own enquiries and bookings, or the whole dealership's?
3. **Master access to dealer data:** may Master open a dealer's data for support, or only see account and subscription details?
4. **Branches:** can one dealer have several branches, with stock per branch?
5. **Booking money:** is the advance amount enough, or do we also track a price breakup and further payments before retail?
6. **Stock arrival:** do we need an *In transit* status before *In stock*?
7. **Insurance timing:** must insurance be uploaded before registration, or can they be entered in either order?
