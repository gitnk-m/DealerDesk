# Dialog, ConfirmDialog, Sheet

- **Dialog:** a short task in a pop-up, such as Log follow-up or Block vehicle. It has `DialogHeader` (with `DialogTitle` and `DialogDescription`), `DialogBody` and `DialogFooter`, plus `size="sm|md|lg|xl"`. `xl` is only for forms with a long list beside them (New parts sale, Receive parts); they fill the screen on phones. The main action is on the right, and Cancel uses `outline`.
- **ConfirmDialog:** before anything hard to undo. Both buttons are verbs (`confirmLabel="Cancel booking"`, `cancelLabel="Keep booking"`). Use `destructive` for red, and `loading` while saving. It can't be dismissed while it is saving.
- **Sheet:** a side panel from the right for record details (a customer profile), so the user keeps their place in the list.

All three trap focus, close on Esc and return focus to the button that opened them.

Files: `src/components/ui/dialog.jsx`, `confirm-dialog.jsx`, `sheet.jsx`
