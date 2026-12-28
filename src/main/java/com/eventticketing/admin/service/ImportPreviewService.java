package com.eventticketing.admin.service;

import com.eventticketing.admin.client.TicketInventoryClient.Preview;
import com.eventticketing.admin.client.TicketingApiException;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Clock;
import java.time.Instant;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public final class ImportPreviewService {
    private final Clock clock;

    public ImportPreviewService(Clock clock) {
        this.clock = clock;
    }

    public record Pending(long eventId, UUID receipt, Instant expiresAt, byte[] digest, String token) {
        public Pending { digest = digest.clone(); }
        @Override public byte[] digest() { return digest.clone(); }
    }

    public Pending issue(long eventId, byte[] bytes, Preview preview) {
        if (preview == null || preview.inventory() == null || preview.rows() == null) {
            throw new TicketingApiException(502, "Could not read the inventory preview.");
        }
        if (preview.matched() <= 0 || preview.previewToken() == null || preview.previewToken().isBlank()
                || preview.inventory().blockReason() != null
                || preview.rows().stream().anyMatch(row -> row.error() != null && !row.error().isBlank())) {
            return null;
        }
        return new Pending(eventId, UUID.randomUUID(), clock.instant().plusSeconds(600),
                digest(bytes), preview.previewToken());
    }

    public String verify(Pending pending, long eventId, byte[] bytes, String receipt, boolean verified) {
        if (!verified || pending == null || pending.eventId() != eventId
                || !pending.receipt().toString().equals(receipt)
                || !pending.expiresAt().isAfter(clock.instant())
                || !MessageDigest.isEqual(pending.digest(), digest(bytes))) {
            throw new TicketingApiException(409, "Preview this workbook again, then verify the assignments.");
        }
        return pending.token();
    }

    private static byte[] digest(byte[] bytes) {
        try {
            return MessageDigest.getInstance("SHA-256").digest(bytes);
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException(ex);
        }
    }
}
