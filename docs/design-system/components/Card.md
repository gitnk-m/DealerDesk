# Card

The basic container on the light workspace: white, 1 px `border`, `radius-lg`, 16 px padding.

- One topic per card: a stock list, today's deliveries, a booking form.
- Title in `card-title`, an optional one-line description in `muted-foreground`, and at most one action (an outline `sm` button) top-right.
- Don't nest cards inside cards. Use a divider (`border`) instead.

shadcn equivalent: `<Card><CardHeader><CardTitle/><CardDescription/></CardHeader><CardContent/></Card>`.
