package com.eventticketing.admin.client;

import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

@Component
public class SeatAvailabilityClient {
    private final RestClient rest;
    private final AdminAccess access;

    public SeatAvailabilityClient(RestClient rest, AdminAccess access) {
        this.rest = rest;
        this.access = access;
    }

    public int update(long eventId, List<Long> seatIds, boolean blocked) {
        Integer count = rest.put().uri("/api/admin/events/{id}/seat-blocks", eventId)
                .headers(access::authorize)
                .body(Map.of("seatIds", seatIds, "blocked", blocked)).retrieve().body(Integer.class);
        if (count == null) throw new TicketingApiException(502, "Missing seat update result.");
        return count;
    }
}
