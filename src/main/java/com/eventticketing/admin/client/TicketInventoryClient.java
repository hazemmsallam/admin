package com.eventticketing.admin.client;

import java.util.List;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.web.client.RestClient;

@Component
public class TicketInventoryClient {
    private static final String ROUTE = "/api/admin/events/{eventId}/ticket-inventory";
    private final RestClient rest;
    private final AdminAccess access;

    public record Inventory(boolean external, int total, int assigned, int issued,
                            String blockReason, List<String> missingLabels) {}
    public record Row(int rowNumber, String seatLabel, String ticketNumber,
                      String sectionName, Long sectionId, String error) {}
    public record Preview(Inventory inventory, List<Row> rows, int matched,
                          List<String> missingLabels, String previewToken) {}
    public TicketInventoryClient(RestClient rest, AdminAccess access) {
        this.rest = rest;
        this.access = access;
    }

    public Inventory inventory(long eventId) {
        return rest.get().uri(ROUTE, eventId).headers(access::authorize)
                .retrieve().body(Inventory.class);
    }

    public byte[] template(long eventId) {
        return rest.get().uri(ROUTE + "/template", eventId).headers(access::authorize)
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
        return rest.post().uri(ROUTE + path, eventId).headers(access::authorize)
                .contentType(MediaType.MULTIPART_FORM_DATA).body(parts).retrieve();
    }
}
