# DealerDesk: working rules

## Approval before code (owner's standing rule, 18/12/2026)
**Before writing or building any code, ask the owner for approval.** Describe what will be built, which files will change and why, then wait for a clear "yes". This applies to every change: new features, fixes, refactors, dependency installs and config changes. Docs-only changes to planning files (`docs/*.md`) may be drafted without approval, but should still be shown to the owner.

## Where things are
- `docs/PRODUCT.md`: product brief and what exists
- `docs/WORKFLOW.md`: the agreed business workflow and decisions
- `docs/STACK.md`: the technical stack
- `docs/design-system/`, `docs/brand/`: design system and brand guidelines (follow them for all UI)

## Branches (owner's rule, 23/12/2026)
- **Version 1** (the live app) lives on `claude/compassionate-pascal-szwoy8`. Make version 1 fixes and updates there, and log every one in `docs/V1_CHANGELOG.md`. Then bring the fix into `v2` as well, and mark it in the log.
- **Version 2** work happens only on the `v2` branch.
- When it isn't clear whether a change is for version 1 or version 2, ask the owner.
