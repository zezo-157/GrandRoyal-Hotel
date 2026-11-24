# features

`PageBase` (shared/page-base.ts, ~100 lines) only connects browser events to these classes and runs their loaders once a page is ready.

| File | Owns |
|---|---|
| `account.feature.ts` | login, register, forgot password, contact form, nationality dropdown |
| `bookings.feature.ts` | booking search/create, details, modify, cancel, history, booking lists |
| `reception.feature.ts` | check-in, check-out, invoices |
| `rooms.feature.ts` | admin rooms, room-type prices, public room cards |
| `staff.feature.ts` | admin staff (create, edit, reset password, deactivate) |
| `operations.feature.ts` | cleaning tasks, maintenance issues, service requests |
| `admin.feature.ts` | dashboard numbers, reports, hotel policies |
| `guest.feature.ts` | guest dashboard, feedback |
| `ui.feature.ts` | table filters, date and password-confirmation rules, table helpers |

Each feature has `submit(event, form)` and/or `click(event, target)` returning `true` when it handled the event, plus loader methods. `FeatureBase` gives every feature the API, session, router, `notify()` (toast) and `showSecret()`.
To add a screen: put its logic in the matching feature (or a new `xyz.feature.ts` registered in `index.ts`), not in `PageBase`.
