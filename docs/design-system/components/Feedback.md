# Feedback, status and history

- **Toast:** `toast.success("Vehicle blocked")`, `toast.error(title, { description })`, or `toast(title, { action })`. `<Toaster />` is mounted once in `App.jsx`.
- **StatusBadge:** `<StatusBadge type="booking" status="needs_vehicle" />`. `STATUSES` maps every workflow status to its word and colour.
- **EmptyState:** says what is missing and what to do next, with an optional action.
- **Spinner** and **Skeleton:** loading states. Buttons have their own `loading` prop.
- **Timeline:** dated history, newest first, for follow-ups and the activity log.
- **Tabs:** split a record into parts. `count` shows a number badge.
- **DropdownMenu** and **RowActions:** the "…" menu on table rows. Mark actions like "Release to stock" as `destructive`.

Files: `src/components/ui/toaster.jsx`, `status-badge.jsx`, `empty-state.jsx`, `spinner.jsx`, `skeleton.jsx`, `timeline.jsx`, `tabs.jsx`, `dropdown-menu.jsx`
