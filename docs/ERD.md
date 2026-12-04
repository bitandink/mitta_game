# ERD
```mermaid
erDiagram
 game_passengers ||--o| game_progress : owns
 game_passengers ||--o| passenger_credentials : authenticates
 game_passengers o|--o| mitta_personal_codes : assigned
 mitta_personal_codes ||--o{ mitta_personal_grace : versions
 mitta_personal_codes ||--o| mitta_auth_limits : limits
 game_passengers ||--o{ mitta_stage_attempts : attempts
 game_passengers ||--o{ mitta_stage_records : records
 game_passengers ||--o{ mitta_mileage : rewards
```
merged_into and audit passenger_id are logical references, not guaranteed foreign keys in the existing schema. Pending codes may have no passenger.
