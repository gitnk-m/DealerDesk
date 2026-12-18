# Sidebar

The navy app navigation that defines Navy Command. It stays on the left on desktop, 248 px wide.

- The logo is on top as the horizontal wordmark: "dealer" in white, "desk" in brand orange.
- Six top-level items at most, each with an outline icon (lucide style, 18 px, 2 px stroke). Mark the current page with `active` (sets `aria-current="page"`).
- The signed-in user and dealership sit at the bottom.
- Below 768 px, collapse it into a shadcn `<Sheet>` opened from a menu button.

shadcn equivalent: `<Sidebar>` from `@/components/ui/sidebar`, which uses the `--sidebar-*` tokens.
