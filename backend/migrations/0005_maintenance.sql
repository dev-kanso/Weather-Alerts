-- Stage 10: when the hourly cleanup last finished (Unix seconds). Additive only.
ALTER TABLE monitor_state ADD COLUMN cleanup_at INTEGER;
