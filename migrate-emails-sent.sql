-- Track when love emails were sent so received-message stats stay hidden until then.
ALTER TABLE spreadly_campaign
    ADD COLUMN emails_sent_at DATETIME NULL DEFAULT NULL AFTER is_active;

-- Past campaigns are assumed to have already delivered their messages.
UPDATE spreadly_campaign
SET emails_sent_at = end_date
WHERE end_date < NOW()
  AND emails_sent_at IS NULL;
