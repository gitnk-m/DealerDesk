# Form fields

Wrap every control in `FormField`. It adds the label, hint, error, required mark and the accessibility wiring (`id`, `aria-describedby`, `aria-invalid`, `aria-required`).

```jsx
<FormField label="Mobile number" required hint="10 digits" error={errors.mobile}>
  <MobileInput value={mobile} onChange={…} />
</FormField>
```

| Control | Use for |
| --- | --- |
| `Input` | Free text |
| `MobileInput` | Indian mobile numbers. Fixed +91 prefix, digits only. A pasted "+91 98431 22075" becomes "9843122075". |
| `SearchInput` | Search with an icon. Give it an `aria-label`. |
| `Textarea` | Follow-up notes |
| `SimpleSelect` | A fixed list: manufacturer, model, variant |
| `Combobox` | A list that can grow: **colour at vehicle intake** (`allowCreate`) |
| `DatePicker` | Dates, shown as DD/MM/YYYY. Use `minDate` / `maxDate` to limit them. |
| `RadioGroup` + `RadioOption` inside `FieldGroup` | One choice from 2–5: follow-up outcome, enquiry source |
| `CheckboxField` | Yes/no |

Rules:
- Mark required fields with `required`, and optional ones with `optional`.
- Errors say how to fix the problem, and clear as soon as the user changes the field.
- Put the format in `hint`, not in the placeholder.

Files: `src/components/ui/form-field.jsx`, `input.jsx`, `textarea.jsx`, `select.jsx`, `combobox.jsx`, `date-picker.jsx`, `calendar.jsx`, `checkbox.jsx`, `radio-group.jsx`
