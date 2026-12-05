-- Security review 2026-12-05: replies to candidates were stored but never reached them (there is
-- no mail here), so "no ghosting" was not true. Each application now gets a private status page;
-- only the SHA-256 of its link's secret is kept.
ALTER TABLE candidates ADD COLUMN status_token_hash TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_candidates_status_token ON candidates(status_token_hash);
