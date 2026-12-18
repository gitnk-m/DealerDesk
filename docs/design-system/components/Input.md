# Input

A text field with a visible label, plus optional hint or error text.

- Always give a `label`. Use `ariaLabel` only for a search box with an icon.
- Put the format in `hint` ("17 characters"), not in the placeholder.
- On a bad value, set `error` with a sentence that says how to fix it. The border turns red and screen readers announce it.
- Chassis and engine numbers: switch the value to the mono text style once saved.

shadcn equivalent: `<Label>` + `<Input>` (+ `<FormMessage>`).
