package com.eventticketing.admin.web;

import com.eventticketing.admin.client.TicketingApiException;
import com.eventticketing.admin.client.TicketingClient;
import com.fasterxml.jackson.databind.JsonNode;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

@Controller
public class LiveBookingController {
    private final RestClient rest;
    private final TicketingClient client;
    private final String key;

    public record Hall(Long id, String name) {}
    public record Event(Long id, String name, Instant startAt, Instant endAt, String status,
                        Integer maxCapacity, Hall hall) {}

    // Pass through the public seat map's evolving geometry, but expose only the report's order fields.
    public record Snapshot(Instant asOf, JsonNode map, List<Order> bookings) {
        boolean validFor(long eventId) {
            if (asOf == null || map == null || bookings == null) return false;
            JsonNode id = map.path("eventId");
            return id.isIntegralNumber() && id.canConvertToLong() && id.longValue() == eventId
                    && map.path("seats").isArray() && map.path("sections").isArray()
                    && bookings.stream().allMatch(order -> order != null && order.valid());
        }
    }

    public record Order(long bookingId, String bookingStatus, String paymentStatus, int quantity,
                        BigDecimal totalAmount, Instant expiresAt, List<Long> seatIds,
                        List<Admission> generalAdmission, List<Long> tableIds) {
        boolean valid() {
            return bookingId > 0 && quantity > 0 && totalAmount != null && expiresAt != null
                    && ("CONFIRMED".equals(bookingStatus) || "PENDING_PAYMENT".equals(bookingStatus))
                    && paymentStatus != null && !paymentStatus.isBlank()
                    && seatIds != null && seatIds.stream().allMatch(id -> id != null && id > 0)
                    && (tableIds == null || tableIds.stream().allMatch(id -> id != null && id > 0))
                    && generalAdmission != null && generalAdmission.stream().allMatch(line -> line != null
                            && line.quantity() > 0 && (line.sectionId() == null || line.sectionId() > 0));
        }
    }
    public record Admission(Long sectionId, int quantity) {}

    public LiveBookingController(RestClient rest, TicketingClient client,
                                 @Value("${BOOKING_ADMIN_KEY:}") String key) {
        this.rest = rest;
        this.client = client;
        this.key = key;
    }

    @GetMapping("/bookings/live")
    public String live() {
        return "booking-live";
    }

    @GetMapping("/bookings/live/events")
    public ResponseEntity<List<Event>> events() {
        try {
            var events = client.listEvents();
            if (events == null || events.stream().anyMatch(e -> e == null || e.id() == null
                    || e.id() < 1 || e.name() == null || e.status() == null)) {
                return error(HttpStatus.BAD_GATEWAY);
            }
            Instant now = Instant.now();
            var visible = events.stream()
                    .filter(e -> "PUBLISHED".equals(e.status()) || "SOLD_OUT".equals(e.status()))
                    .filter(e -> e.endAt() == null || e.endAt().isAfter(now))
                    // The summary has no maxCapacity. Avoid a detail request per event.
                    .map(e -> new Event(e.id(), e.name(), e.startAt(), e.endAt(), e.status(),
                            null, new Hall(e.hallId(), e.hallName())))
                    .toList();
            return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(visible);
        } catch (TicketingApiException | RestClientException ex) {
            return error(HttpStatus.BAD_GATEWAY);
        }
    }

    @GetMapping("/bookings/live/events/{eventId}")
    public ResponseEntity<Snapshot> snapshot(@PathVariable long eventId) {
        if (eventId < 1) return error(HttpStatus.BAD_REQUEST);
        if (key.isBlank()) return error(HttpStatus.SERVICE_UNAVAILABLE);
        try {
            Snapshot snapshot = rest.get().uri("/api/admin/booking-report/live/{eventId}", eventId)
                    .header("X-Admin-Key", key).retrieve().body(Snapshot.class);
            if (snapshot == null || !snapshot.validFor(eventId)) return error(HttpStatus.BAD_GATEWAY);
            return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(snapshot);
        } catch (TicketingApiException | RestClientException ex) {
            return error(HttpStatus.BAD_GATEWAY);
        }
    }

    private static <T> ResponseEntity<T> error(HttpStatus status) {
        return ResponseEntity.status(status).cacheControl(CacheControl.noStore()).build();
    }
}
