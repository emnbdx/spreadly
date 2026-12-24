-- Track each love-email delivery so a send can show progress and resume after a timeout.
CREATE TABLE IF NOT EXISTS spreadly_email_send (
    id INT NOT NULL AUTO_INCREMENT,
    campaign_id INT NOT NULL,
    user_id INT NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'pending',
    error_message VARCHAR(255) NULL,
    sent_at DATETIME NULL,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY unique_campaign_user_send (campaign_id, user_id),
    KEY idx_email_send_campaign_status (campaign_id, status),
    CONSTRAINT fk_email_send_campaign FOREIGN KEY (campaign_id) REFERENCES spreadly_campaign (id) ON DELETE CASCADE,
    CONSTRAINT fk_email_send_user FOREIGN KEY (user_id) REFERENCES spreadly_user (id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;
