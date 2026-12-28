package com.eventticketing.admin.client;

import java.math.BigDecimal;
import java.util.List;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

@Component
public class TableSalesClient {
    private static final String TABLES = "/api/admin/events/{eventId}/tables";
    private static final ParameterizedTypeReference<List<TableOffer>> OFFERS = new ParameterizedTypeReference<>() {};
    private final RestClient rest;
    private final AdminAccess access;

    public record TableOffer(long tableId, long sectionId, String sectionName, String label,
                             int guestCapacity, List<Long> seatIds, String sellingMode,
                             String ticketMode, BigDecimal price, boolean overridden, BigDecimal priceOverride) {}
    public record TableOverride(long tableId, String sellingMode, String ticketMode, BigDecimal price) {}
    public record TableSettings(List<TableOverride> tables) {}

    public TableSalesClient(RestClient rest, AdminAccess access) {
        this.rest = rest;
        this.access = access;
    }

    public List<TableOffer> tables(long eventId) {
        return rest.get().uri(TABLES, eventId).headers(access::authorize).retrieve().body(OFFERS);
    }

    public List<TableOffer> replaceTableOverrides(long eventId, TableSettings settings) {
        return rest.put().uri(TABLES, eventId).headers(access::authorize)
                .contentType(MediaType.APPLICATION_JSON).body(settings).retrieve().body(OFFERS);
    }
}
