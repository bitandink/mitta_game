# Database schema
Source: sql/passenger_schema.sql, personal_codes.sql, accounts_v21.sql, accounts_v211.sql, accounts_v213.sql. Actual production schema must be verified separately.

| Table | Key | Purpose |
|---|---|---|
| game_passengers | id UUID | nickname, character, account_status, merged_into, session_version |
| game_progress | passenger_id | completed_stages, rune_puzzle, revision, saved_at |
| passenger_credentials | passenger_id | password_hash, legacy recovery, reset_required, reset_expires_at |
| mitta_personal_codes | id; unique passenger_id | code hash, version, expiry, blocked |
| mitta_personal_grace | slot_id, version | old gate session deadline |
| mitta_auth_limits | slot_id | 10-minute request counter |
| mitta_admin_audit | id | action, passenger_id, timestamp |
| mitta_stage_attempts | passenger_id, stage | attempt token, start time |
| mitta_stage_records | passenger_id, stage | first completion, best duration |
| mitta_mileage | passenger_id, event_key | reward amount and date |

Legacy mitta_codes and mitta_gate_state are not the personal-code authority. Service-role API only; never expose secrets or credential hashes.
