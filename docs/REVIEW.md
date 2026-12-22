# DealerDesk review: security, weak spots and visual match (20/12/2026)

Scope: the database (tables, access rules, functions), the two server functions, the app code, its packages, and every screen at computer (1280 px) and phone (390 px) widths as admin and executive. Nothing was changed during the review. See the outcome below.

Severity: **High** = fix before real customers use it · **Medium** = fix soon · **Low** = tidy-up · **Info** = for going live.

## What was checked and is sound

- **Every table has row-level security on.** Each dealer sees only its own data. Executives see only their own customers, enquiries, bookings, sales, services and history. The admin sees the whole dealership. Master sees everything.
- **Clients can't change statuses directly.** Statuses move only through server actions, which check the person's role, their dealership and whether the subscription allows changes. Clients may update only named, harmless columns, such as a customer's address or the read time of a notification.
- **Every server action has a fixed search path, and none is callable while signed out.** The internal helpers (logging, alerts, moving records) can't be called from the app at all.
- **The activity log and follow-up history can't be edited or deleted.**
- **Logins:**
  - A disabled user loses access to data at once, because the rules check `active` on every request.
  - Changing your own password asks for the current one.
  - Public sign-up is off.
- **Secrets:**
  - No secret key or password is in the code or its history; `.env.local` was never committed.
  - The app uses only the publishable key.
  - The secret key lives only inside the two Supabase server functions.
- **No unsafe HTML.** There is no `dangerouslySetInnerHTML` or `eval`. Customer names and notes are shown as plain text. Phone links use only mobile numbers the database has already checked (10 digits).
- **Password reset rules:** 16 checks passed. An admin can't reset another dealer's staff, another admin, Master or themselves. Executives can't reset anyone. The password is never logged.
- **Screens:**
  - At most one orange button per screen.
  - No unlabelled buttons.
  - No sideways scrolling on any screen at 390 px.
  - Dates are always DD/MM/YYYY.
  - No errors in the browser.

## Outcome (22/12/2026)

All findings were fixed except S1, which the owner accepted. Approved 22/12/2026.

| # | Outcome |
|---|---|
| S1 | **Accepted as is.** Only Trulle Tech holds the Master login. Opening a dealer from the Master screens is still logged. Revisit if Trulle Tech adds staff. |
| S2 | **Fixed.** React Router 7.18, Vite 8 with the React plugin 6, Tailwind 4.3.5. `npm audit` reports no known problems. Node 22 is pinned in `.nvmrc` for Netlify builds. |
| S3 | **Done by the owner** in the Supabase dashboard. |
| S4 | **Fixed.** A reset now ends all the person's sessions (`end_user_sessions()`), so other devices are signed out within the hour. |
| S5 | **Fixed.** Only active logins can edit their own profile. |
| S6 | **Fixed.** Subscription status is only answered for your own dealer, or for Master and the server functions. |
| S7 | **Fixed.** The add-user function returns a plain message and keeps the detail in its logs. |
| S8 | **Fixed.** Execute on `check_retail_active()` is removed. |
| S9 | **Fixed.** `public/_headers` sets the security headers on Netlify: content security policy, no framing, referrer policy, HSTS and permissions policy. Both server functions accept browser calls only from `https://dealerdesk-trulle.netlify.app` and local testing; more addresses can be added in their `ALLOWED_ORIGINS` secret. |
| W1 | **Fixed.** `scripts/functions-test.sh` runs saved tests for both server functions against a stand-in Supabase (9 tests). |
| W2 | **Fixed.** The demo script ignores extra spaces and case, and lists the dealer names it found. |
| V1, V2 | **Fixed.** Those controls are 40 px. On phones, table row menus are 40 px too. |
| V3 | **Fixed.** One `formatMobile()` shows +91 98431 22075 everywhere. |
| V4 | **Fixed** the design system's way: Cancel and Go back in dialogs are ghost buttons. |
| V5 | **Fixed.** Invoice, policy, engine, chassis and registration numbers use the mono font. |
| V6 | **Fixed.** The `--ink` token replaces the typed colour. |

Also fixed: refreshing a page on Netlify no longer shows "Page not found" (`public/_redirects`).

## Findings

### Security

| # | Severity | Finding | Where | What could go wrong | Suggested fix |
|---|---|---|---|---|---|
| S1 | Medium | **Master's visits are logged by the app, not enforced by the database.** The "DealerDesk opened this dealer's data" entry is written when Master opens a dealer's page. Master's login can still read any dealer's records through the API without that entry. | `activity_log`, `can_read_dealer()`, `master_open_dealer()` | If the Master login is misused (or its password leaks), reads of dealer data might leave no trace. | Make the database require a recent "opened" entry before Master can read a dealer's records (for example, access lasts 8 hours after opening). Or accept this, since Master is only Trulle Tech. |
| S2 | Medium | **Outdated packages with published problems:**<br>• **react-router 6.30:** open-redirect and slow-pattern issues. Low risk here, because the app never navigates to a path typed by a user.<br>• **Vite 5:** remote code execution, but only while the *development* server is shared on a network.<br>• **tar**, inside the Tailwind build tool: build machine only. | `package.json` | The live app is little affected today, but these issues pile up, and the Vite one matters if `npm run dev -- --host` is ever used. | Upgrade react-router to 7, and Vite and the Tailwind plugin to current versions. Then re-run every browser test. Medium effort. |
| S3 | Medium | **Supabase Auth settings are not in the code.** The app asks for at least 8 characters, but Supabase's own minimum is 6 unless it's changed. | Supabase dashboard → Authentication | A password set outside the app's forms could be weaker than intended. | In the dashboard: set the minimum password length to 8, turn on leaked-password protection if your plan has it, and confirm sign-ups stay off. No code needed. |
| S4 | Low | **A password reset doesn't sign the person out of devices already signed in.** Disabling a login does cut access at once. | `supabase/functions/reset-password` | If a phone is lost, resetting the password alone leaves that phone signed in. | Have the reset also end the person's existing sessions. Until then, disable and re-enable the login, which cuts access immediately. |
| S5 | Low | **A disabled user can still change their own name and mobile** while an old session lasts (up to about an hour). | `profiles_update` rule | Minor: a disabled person could edit their own profile line. | Add "and active" to the own-row part of that rule. |
| S6 | Low | **Any signed-in user can ask for the subscription status of another dealer** if they know its internal ID. IDs are long random values, so they can't be guessed. | `dealer_access()`, `subscription_status()` | They'd learn "active / expiring / grace", nothing else. | Allow these only for your own dealer, or for Master. |
| S7 | Low | **The add-user function returns raw database error text** to the browser in one rare failure path. | `supabase/functions/create-user`, last step | Shows internal table or column names. | Return a plain message instead and keep the detail in the function's logs. |
| S8 | Low | **One trigger function can be called by signed-out users.** It can't actually run outside a trigger, so this is harmless. | `check_retail_active()` | None in practice. | Remove the permission, for consistency. |
| S9 | Info | **Before going live on a web host,** add security headers: a content security policy, a frame-ancestors/X-Frame-Options rule, and a referrer policy. Limit the two server functions to the app's own web address instead of "any site". | Hosting setup, `supabase/functions/*` | Without them, the app could be framed by another site, or the functions called from other sites (they still need a valid login). | Set the headers at the host, and change `Access-Control-Allow-Origin` from `*` to the app's address. |

### Weak spots in the code

| # | Severity | Finding | Where | Suggested fix |
|---|---|---|---|---|
| W1 | Low | **The two server functions have no saved tests.** The reset-password rules were tested during this review, but that test isn't kept in the project. | `supabase/functions/` | Add the Deno test used in this review, so the rules are checked after every change. |
| W2 | Low | **The demo-data script needs the dealer name to be exactly "Demo Motors",** and its error message doesn't say what it found. | `supabase/seed/demo_motors.sql` | Ignore extra spaces, and list the dealer names it found when it can't match. |

### Visual mismatches with the design system

| # | Severity | Finding | Where | Design rule | Suggested fix |
|---|---|---|---|---|---|
| V1 | Medium | **Small tap targets on phones.** The "…" row menus are 32 px (Users, Vendors, Financiers, Catalogue). So are Catalogue's "Add model" and variant buttons (25–32 px), the Dashboard's "See all" links (20 px) and Services' "Change" link (20 px). | `RowActions` in `data-table.jsx`, `CataloguePage.jsx`, `DashboardPage.jsx` / `WorkList.jsx`, `ServicesPage.jsx` | Controls are at least 40 px. Small (32 px) buttons only inside tables. | On phones, make these 40 px, or give the links a 40 px tap area. |
| V2 | Low | **Small (32 px) buttons outside tables on computer screens:** the quick-date buttons in the follow-up and service-call dialogs, "Add another bike", "Add a vendor/financier", "+1 year", "Mark all read" in the bell, and "Add service" in the model dialog. | Those dialogs and `NotificationBell.jsx` | As V1. | Use the 40 px default size. |
| V3 | Low | **Mobile numbers show as +91 9843122075.** The design writes them as +91 98431 22075. | 16 places (sheets, lists, dashboard) | Mobile numbers as +91 98xxx xxxxx. | One shared `formatMobile()` helper, used everywhere. |
| V4 | Low | **Cancel and Go back buttons in dialogs are outline.** The design makes them ghost. | 22 dialogs and `confirm-dialog.jsx` | *Cancel* in dialogs is ghost. | Change the variant in one place per dialog. Or keep outline and update the design system, since outline is easier to see on phones. |
| V5 | Low | **Some numbers aren't in the mono font:** invoice and policy numbers on the sale panel, engine numbers on the booking panel and in the bike chooser, and chassis numbers in the Dashboard lists. | `SalePanel.jsx`, `BookingPanel.jsx`, `VehicleChoice.jsx`, `DashboardPage.jsx` | Chassis, engine and invoice numbers use mono. | Wrap them in `<Mono>`. |
| V6 | Low | **One colour is typed in directly** (#0b1220, the near-black text on orange badges and the dialog shade) instead of coming from a design token. | `AppSidebar.jsx`, `NotificationBell.jsx`, `dialog.jsx` | Colours come from tokens. | Add a token and use it. |

## Not covered

- **Real-device testing:** screens were checked in a test browser with sample data, not on the live Supabase project or a real phone.
- **Load and performance:** not tested. Lists load every record in one go, which is fine for one showroom, but should be revisited at a few thousand records per list.
- **Dark theme:** the design system defines one, but the app doesn't offer it yet.
