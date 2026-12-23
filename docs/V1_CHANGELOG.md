# DealerDesk version 1: change log

Version 1 was finished on **23/12/2026** at commit `ca748a5` and is live at <https://dealerdesk-trulle.netlify.app/>.
From then on, version 1 changes only through fixes and small updates, each listed here. Version 2 is built separately (see "Branches" below).

## Branches
| Branch | What goes there |
| --- | --- |
| `claude/compassionate-pascal-szwoy8` | **Version 1**: the live app. Fixes and small updates only, each logged below. |
| `v2` | **Version 2**: spare parts and workshop ([V2_PLAN.md](V2_PLAN.md)). Started from version 1 at `ca748a5`. |

Every version 1 change is also brought into `v2`, so version 2 never loses a fix. The "In v2" column records that.

## How to log a change
Add a row to the top of the table: the date, what changed in plain words, the commit, whether SQL must be run or a server function redeployed, and whether it has been brought into `v2`.

## Changes after release

| Date | Change | Commit | Owner steps (SQL / functions / publish) | In v2 |
| --- | --- | --- | --- | --- |
| 23/12/2026 | Version 1 finished. This log and the `v2` branch were created. | (this commit) | None | Yes |

## Version 1 at release (summary)
What was built is described in [PRODUCT.md](PRODUCT.md) and [WORKFLOW.md](WORKFLOW.md). The last steps before release were:
- 22/12/2026: security and design review fixes, refresh fix on Netlify, the clear-data script (`a7bff54`).
- 22/12/2026: dashboard search by mobile, registration or chassis number (`ca748a5`).
