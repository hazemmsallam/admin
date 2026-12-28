package com.eventticketing.admin.web;

import com.eventticketing.admin.client.BookingReportClient.Snapshot;
import com.eventticketing.admin.client.BookingReportClient;
import com.eventticketing.admin.client.TicketingApiException;
import com.eventticketing.admin.client.EventClient;
import java.time.Instant;
import java.util.List;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.client.RestClientException;

@Controller
public class LiveBookingController {
    private final BookingReportClient reports;
    private final EventClient client;

    public record Hall(Long id, String name) {}
    public record Event(Long id, String name, Instant startAt, Instant endAt, String status,
                        Integer maxCapacity, Hall hall) {}

    public LiveBookingController(BookingReportClient reports, EventClient client) {
        this.reports = reports;
        this.client = client;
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
        if (!reports.configured()) return error(HttpStatus.SERVICE_UNAVAILABLE);
        try {
            Snapshot snapshot = reports.snapshot(eventId);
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
