package com.eventticketing.admin.client;

import java.math.BigDecimal;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.web.client.RestClient;

@Component
public class TicketInventoryClient {
    private static final String ROUTE = "/api/admin/events/{eventId}/ticket-inventory";
    private static final String TABLES = "/api/admin/events/{eventId}/tables";
    private static final ParameterizedTypeReference<List<TableOffer>> OFFERS = new ParameterizedTypeReference<>() {};
    private final RestClient rest;
    private final String adminKey;

    public record Inventory(boolean external, int total, int assigned, int issued,
                            String blockReason, List<String> missingLabels) {}
    public record Row(int rowNumber, String seatLabel, String ticketNumber,
                      String sectionName, Long sectionId, String error) {}
    public record Preview(Inventory inventory, List<Row> rows, int matched,
                          List<String> missingLabels, String previewToken) {}
    public record TableOffer(long tableId, long sectionId, String sectionName, String label,
                             int guestCapacity, List<Long> seatIds, String sellingMode,
                             String ticketMode, BigDecimal price, boolean overridden, BigDecimal priceOverride) {}
    public record TableOverride(long tableId, String sellingMode, String ticketMode, BigDecimal price) {}
    public record TableSettings(List<TableOverride> tables) {}

    public TicketInventoryClient(RestClient rest, @Value("${BOOKING_ADMIN_KEY:}") String adminKey) {
        this.rest = rest;
        this.adminKey = adminKey;
    }

    private String key() {
        if (adminKey.isBlank()) {
            throw new TicketingApiException(503, "Ticket inventory is not configured.");
        }
        return adminKey;
    }

    public Inventory inventory(long eventId) {
        return rest.get().uri(ROUTE, eventId).header("X-Admin-Key", key())
                .retrieve().body(Inventory.class);
    }

    public List<TableOffer> tables(long eventId) {
        return rest.get().uri(TABLES, eventId).header("X-Admin-Key", key()).retrieve().body(OFFERS);
    }

    public List<TableOffer> replaceTableOverrides(long eventId, TableSettings settings) {
        return rest.put().uri(TABLES, eventId).header("X-Admin-Key", key())
                .contentType(MediaType.APPLICATION_JSON).body(settings).retrieve().body(OFFERS);
    }

    public byte[] template(long eventId) {
        return rest.get().uri(ROUTE + "/template", eventId).header("X-Admin-Key", key())
                .retrieve().body(byte[].class);
    }

    public Preview preview(long eventId, byte[] bytes) {
        return upload(eventId, "/preview", bytes, null).body(Preview.class);
    }

    public Inventory confirm(long eventId, byte[] bytes, String token) {
        if (token == null || token.isBlank()) throw new IllegalArgumentException("Missing preview token");
        return upload(eventId, "/confirm", bytes, token).body(Inventory.class);
    }

    private RestClient.ResponseSpec upload(long eventId, String path, byte[] bytes, String token) {
        var parts = new LinkedMultiValueMap<String, Object>();
        parts.add("file", new ByteArrayResource(bytes) {
            @Override public String getFilename() { return "inventory.xlsx"; }
        });
        if (token != null) {
            parts.add("previewToken", token);
            parts.add("verified", "true");
        }
        return rest.post().uri(ROUTE + path, eventId).header("X-Admin-Key", key())
                .contentType(MediaType.MULTIPART_FORM_DATA).body(parts).retrieve();
    }
}
