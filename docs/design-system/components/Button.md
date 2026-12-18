# Button

Buttons start actions: adding a vehicle, saving a booking, generating an invoice.

- **primary** (orange): the one main action on a screen, such as *Add vehicle* or *Confirm delivery*. Use only one per view.
- **outline**: secondary actions next to a primary one, such as *Export* or *View*.
- **ghost**: toolbar and table-row actions, and *Cancel* in dialogs.
- **navy**: brand emphasis on light screens when orange is already in use, for example *Generate invoice*.
- **destructive**: actions that can't be undone, such as *Cancel booking* or *Delete vehicle*. Always confirm in a dialog first.

Sizes: `sm` (32 px) inside tables, `md` (40 px) as the default, `lg` (48 px) for touch screens at the delivery desk. An `icon` button needs `ariaLabel`.

shadcn equivalent: `<Button variant="default|outline|ghost|destructive">`. Map `primary` to `default`.
