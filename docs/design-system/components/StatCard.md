# StatCard

A KPI tile for the top of a dashboard: label, big number, optional change.

- Use 3–4 in a row (`repeat(auto-fit, minmax(200px, 1fr))`).
- Format money as Indian rupees with lakh and crore grouping (₹ 12,40,000).
- `trend="up"` colours the delta green, and `down` colours it red. Write the delta so it makes sense without colour ("+12 vs last month").
