# Authentication
1. POST /api/login validates code hash, expiry, blocked flag and active owner; issues signed gate cookie.
2. /api/passengers checkin selects register/login/migrate by assigned UUID and credential presence.
3. Login validates password against the assigned UUID, then nickname; signed passenger cookie includes session_version.
4. Password reset requires change within 24 hours; change invalidates old passenger sessions. Gate rotation allows existing gate sessions up to 60 minutes, bounded by old expiry.
5. Merge blocks source code, clears its grace and increments both passenger session versions. Target must re-login with its own code and password. Rebind invalidates old code hash; rotate before unblock.
6. Inspect Vercel Runtime Logs for password_mismatch, nickname_mismatch, missing_credentials, slot_mismatch or missing_profile_or_progress. Never log passwords, hashes, or cookies.
