-- WP-41: an organization may show candidates how well it keeps its answer promise. Off until an
-- admin turns it on; shown only from five settled applications up.
ALTER TABLE orgs ADD COLUMN publish_promises INTEGER NOT NULL DEFAULT 0 CHECK (publish_promises IN (0, 1));
