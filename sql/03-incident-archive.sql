
-- Add archive timestamp to existing incidents
ALTER TABLE incident
ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ DEFAULT NULL;

-- Index for active incident queries
CREATE INDEX IF NOT EXISTS idx_incident_archived_at
ON incident (archived_at);
