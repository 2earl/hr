-- Security review 2026-12-05: console session IDs were stored as the cookie's secret itself, so
-- anyone reading the database could take over a session. The ID is now the secret's SHA-256.
-- Existing sessions can't be converted (the secret isn't kept anywhere else): everyone signs in
-- again once.
DELETE FROM console_sessions;
