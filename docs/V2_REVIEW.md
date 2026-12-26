# DealerDesk version 2 review: security, speed and design (26/12/2026)

Step 8, part A. Nothing in the app was changed during this review. Fixes follow the owner's approval.

**High** = fix before the first dealer · **Medium** = fix before going live · **Low** = tidy-up

## Checked and sound
- Every table has access rules, and nothing in the database is open to people who aren't signed in.
- A second dealer's four logins could read none of the first dealer's records. They called every server action that takes a record's ID with the first dealer's IDs, and none worked, apart from the yes/no answer in finding 3.
- Each login reads only its own areas: Service sees no sales, receipts or customer list; Sale sees no job cards or parts; only the Admin sees the activity log and other logins.
- Forged records were refused or corrected: a login can't write for another dealer, choose who added a record, back-date it, or give an enquiry a false status. An Admin can't change the subscription.
- The two server functions check the caller themselves. No secret key is in the code. `npm audit` reports no known problems. Signing out clears the data held in the browser.
- 858 database checks pass. On a phone, no screen for any login scrolls sideways, and no screen had a browser error or more than one orange button.

## Findings

| # | Level | Finding | Suggested fix |
|---|---|---|---|
| 1 | **High** | **Lists become slow as a dealer grows.** The access check runs again for every single record. With 10,000 customers the customer list took 6 seconds in the database and the enquiry list 11; Supabase stops a request after about 8. It's the same kind of rule in version 1. | Check access once per request instead of once per record, in every table's reading rule. Tried on the same data: 6 and 11 thousandths of a second. Who can see what stays the same. One new database file. |
| 2 | Medium | **Wide tables cut off their last columns on a 1280 px screen.** Worst: Activity log (who did it and the kind are out of sight), Bookings (Status), Retailed bikes, All services and All enquiries. They can be scrolled sideways, but nothing shows that. | Let long text wrap and put small details under each other, so every column fits. |
| 3 | Low | A login that knows another dealer's internal ID could ask whether that dealer has Workshop and parts switched on. Nothing else is given. | Answer only for your own dealer. |
| 4 | Low | The page with sample buttons and forms (`/ui`) can be opened by anybody. It shows no data. | Remove it from the published app. |
| 5 | Low | Adding a login accepts a password longer than 72 characters, which Supabase can't use. Reset password already refuses it. | The same check and message in `create-user`. |
| 6 | Low | A login could, by going around the app, add a customer who is already marked as deleted, in its own dealership. | Always start new records as not deleted. |
| 7 | Low | On the Logins screen, Service is described as "Service follow-up calls, receiving and selling spare parts". The workshop is missing. | Add job cards to the description. |
| 8 | Low | Headings of number columns (Price, Stock, Total) sit up to 12 px higher than the others. | Line them up. |
| 9 | Low | The Bookings tab "All bookings" leaves out retailed ones, so it can show 9 next to "Retailed 13". | Rename it "Not retailed". |

## For the owner, in the live Supabase project (part C)
- Authentication: public sign-ups off, and at least 8 characters for a password.
- Leaked-password protection, once the project is on the Pro plan.

## Not covered
- A real phone, and the live project itself.
- Very large dealers: lists are still loaded in full, which is fine for several thousand records.
