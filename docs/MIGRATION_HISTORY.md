# Migration history
- v2.1: accounts_v21.sql — status, session version, limits, audit.
- v2.1.1: accounts_v211.sql — ranking, mileage backfill, password change, merge.
- v2.1.2: accounts_v212.sql — merged-code guard, admin filtering and diagnostics.
- v2.1.3: accounts_v213.sql — includes v2.1.2 function/guard changes; requires v2.1.1. Adds merge preconditions, clears in-flight attempts, invalidates old code on rebind, checks all 13 stages for journey reward. No automatic merge or password reset.
Apply v2.1.3 only after staging verification and backup. Do not rerun older migrations over newer functions.
