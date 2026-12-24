<?php

namespace App\Models;

use PDO;

class EmailSend
{
    public const STATUS_PENDING = 'pending';
    public const STATUS_SENDING = 'sending';
    public const STATUS_SENT = 'sent';
    public const STATUS_FAILED = 'failed';

    private const STALE_SENDING_SECONDS = 60;

    private PDO $db;
    private string $tablePrefix;

    public function __construct(PDO $db, string $tablePrefix = '')
    {
        $this->db = $db;
        $this->tablePrefix = $tablePrefix;
    }

    public function prepareQueue(int $campaignId): int
    {
        $stmt = $this->db->prepare("
            INSERT INTO {$this->tablePrefix}email_send (campaign_id, user_id, status)
            SELECT cu.campaign_id, cu.user_id, ?
            FROM {$this->tablePrefix}campaign_user cu
            WHERE cu.campaign_id = ?
              AND cu.receiver = 1
              AND EXISTS (
                    SELECT 1
                    FROM {$this->tablePrefix}love l
                    WHERE l.campaign_id = cu.campaign_id
                      AND l.id_receiver = cu.user_id
              )
              AND NOT EXISTS (
                    SELECT 1
                    FROM {$this->tablePrefix}email_send es
                    WHERE es.campaign_id = cu.campaign_id
                      AND es.user_id = cu.user_id
              )
        ");
        $stmt->execute([self::STATUS_PENDING, $campaignId]);

        return $stmt->rowCount();
    }

    public function retryFailed(int $campaignId): int
    {
        $stmt = $this->db->prepare("
            UPDATE {$this->tablePrefix}email_send
            SET status = ?, error_message = NULL
            WHERE campaign_id = ?
              AND status = ?
        ");
        $stmt->execute([self::STATUS_PENDING, $campaignId, self::STATUS_FAILED]);

        return $stmt->rowCount();
    }

    public function releaseStaleSending(int $campaignId): void
    {
        $stmt = $this->db->prepare("
            UPDATE {$this->tablePrefix}email_send
            SET status = ?
            WHERE campaign_id = ?
              AND status = ?
              AND updated_at < DATE_SUB(NOW(), INTERVAL " . self::STALE_SENDING_SECONDS . " SECOND)
        ");
        $stmt->execute([self::STATUS_PENDING, $campaignId, self::STATUS_SENDING]);
    }

    public function claimNext(int $campaignId): ?array
    {
        $this->releaseStaleSending($campaignId);
        $this->db->beginTransaction();

        try {
            $stmt = $this->db->prepare("
                SELECT es.id, es.campaign_id, es.user_id, u.name, u.email
                FROM {$this->tablePrefix}email_send es
                JOIN {$this->tablePrefix}user u ON u.id = es.user_id
                WHERE es.campaign_id = ?
                  AND es.status = ?
                ORDER BY es.id
                LIMIT 1
                FOR UPDATE
            ");
            $stmt->execute([$campaignId, self::STATUS_PENDING]);
            $row = $stmt->fetch(PDO::FETCH_ASSOC);

            if (!$row) {
                $this->db->commit();
                return null;
            }

            $update = $this->db->prepare("
                UPDATE {$this->tablePrefix}email_send
                SET status = ?, error_message = NULL
                WHERE id = ?
            ");
            $update->execute([self::STATUS_SENDING, $row['id']]);
            $this->db->commit();

            return $row;
        } catch (\Throwable $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            throw $e;
        }
    }

    public function markSent(int $id): void
    {
        $stmt = $this->db->prepare("
            UPDATE {$this->tablePrefix}email_send
            SET status = ?, error_message = NULL, sent_at = NOW()
            WHERE id = ?
        ");
        $stmt->execute([self::STATUS_SENT, $id]);
    }

    public function markFailed(int $id, string $errorMessage): void
    {
        $stmt = $this->db->prepare("
            UPDATE {$this->tablePrefix}email_send
            SET status = ?, error_message = ?
            WHERE id = ?
        ");
        $stmt->execute([
            self::STATUS_FAILED,
            mb_substr($errorMessage, 0, 255),
            $id,
        ]);
    }

    public function getCounts(int $campaignId): array
    {
        $this->releaseStaleSending($campaignId);

        $stmt = $this->db->prepare("
            SELECT status, COUNT(*) AS total
            FROM {$this->tablePrefix}email_send
            WHERE campaign_id = ?
            GROUP BY status
        ");
        $stmt->execute([$campaignId]);

        $counts = [
            'total' => 0,
            'pending' => 0,
            'sending' => 0,
            'sent' => 0,
            'failed' => 0,
        ];

        foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $row) {
            $status = $row['status'];
            $total = (int) $row['total'];
            if (isset($counts[$status])) {
                $counts[$status] = $total;
            }
            $counts['total'] += $total;
        }

        return $counts;
    }

    public function getProgress(int $campaignId, bool $legacyAlreadySent): array
    {
        $counts = $this->getCounts($campaignId);
        $processed = $counts['sent'] + $counts['failed'];
        $remaining = $counts['pending'] + $counts['sending'];
        $percent = $counts['total'] > 0 ? (int) floor(($processed / $counts['total']) * 100) : 0;

        if ($counts['total'] === 0 && $legacyAlreadySent) {
            $state = 'complete';
            $percent = 100;
        } elseif ($counts['total'] === 0) {
            $state = 'idle';
        } elseif ($remaining > 0 && $processed === 0 && $counts['sending'] === 0) {
            $state = 'queued';
        } elseif ($remaining > 0) {
            $state = 'interrupted';
        } elseif ($counts['failed'] > 0) {
            $state = 'complete_with_errors';
            $percent = 100;
        } else {
            $state = 'complete';
            $percent = 100;
        }

        return [
            'state' => $state,
            'total' => $counts['total'],
            'pending' => $counts['pending'],
            'sending' => $counts['sending'],
            'sent' => $counts['sent'],
            'failed' => $counts['failed'],
            'processed' => $processed,
            'remaining' => $remaining,
            'percent' => $percent,
            'legacy_complete' => $counts['total'] === 0 && $legacyAlreadySent,
        ];
    }
}
