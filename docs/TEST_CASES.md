# QA
Use isolated Supabase and Vercel environment with synthetic accounts A/B/C. Never merge or delete production accounts for QA.

| Test | Expected |
|---|---|
| A into B | A merged and blocked; B code/hash unchanged; B old password logs in with fresh gate |
| A code after merge | denied even with old cookie |
| B old passenger cookie | denied; fresh login succeeds |
| Missing progress/target credential | merge rolls back |
| Merge source with incoming history | rejected |
| Duplicate clear/mileage | no duplicate event key |
| Rebind A to code-free B | old code denied even after unblock; rotate then unblock succeeds |
| Reset/change | temporary expires, old password/session denied |
| Rotation | old gate cookie allowed up to 60 minutes, then denied |
| Inactive/delete | separate list, restore works, delete only eligible test account |
| Ranking | active only, historical rewards not weekly |

Local mock tests: node tests/ranking-api.mjs; node tests/auth-api.mjs. These do not execute SQL or verify concurrency. Compare target credential hash equality in staging without displaying hashes. Test concurrent merge/finish/reset and verify backup restore before production.
