# Business rules
- UUID is identity; nickname is display name. Current issuance rejects duplicate nicknames (known limitation).
- Active accounts only in default list/rankings. Inactive accounts may restore/delete; merged accounts are historical and cannot login.
- Merge requires two active accounts, both progress rows and target password. Source with incoming merge history is rejected. Target password, code and rune puzzle remain unchanged; ordinary completion and reward records merge without duplicate event keys. Source moon completion is not imported. In-flight attempts are discarded.
- Rebind requires active source and target without a code; old code is invalidated, rotate then unblock.
- Rewards: 100 ordinary clear, 300 moon, 500 journey; historical timestamps are unknown and must not be fabricated. PB reward 20 per stage/day.
- Permanent deletion is irreversible; only inactive accounts without incoming merge history. Linked code, progress, credentials and ranking data are removed. Audit history remains.
