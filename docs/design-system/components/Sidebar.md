# Sidebar

The navy app navigation that defines Navy Command. It stays on the left on desktop, 248 px wide.

- The logo is on top as the horizontal wordmark: "dealer" in white, "desk" in brand orange.
- Six top-level rows at most. A row is a link, or a category (Sales, Manage) that opens to its links. One category is open at a time, and the one holding the current page opens by itself. A category with a single link for a login shows as that link. A login with six links or fewer in all (Sale, Service) sees them directly, without categories.
- Each row and link comes with an outline icon (lucide style, 18 px, 2 px stroke). Mark the current page with `active` (sets `aria-current="page"`).
- The logo and the signed-in user (with *Sign out*) always stay in view. Only the links between them scroll, on very short screens.
- Below 768 px, collapse it into a shadcn `<Sheet>` opened from a menu button.

shadcn equivalent: `<Sidebar>` from `@/components/ui/sidebar`, which uses the `--sidebar-*` tokens.
