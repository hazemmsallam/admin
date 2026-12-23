package com.eventticketing.admin.web;

import java.time.Instant;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import com.eventticketing.admin.client.TicketingApiException;
import com.eventticketing.admin.client.TicketingClient;

@Controller
public class BookingActivityController {
    public record Entry(Instant at, String operation, String outcome, Long bookingId, Long eventId,
                        Integer quantity, String status, Integer httpStatus, String problem) {}
    private final RestClient rest;
    private final TicketingClient client;
    private final String key;

    public BookingActivityController(RestClient rest, TicketingClient client,
                                     @Value("${BOOKING_ADMIN_KEY:}") String key) {
        this.rest = rest;
        this.client = client;
        this.key = key;
    }

    @GetMapping("/bookings/activity")
    public String activity(@RequestParam(required=false) Long eventId,
                           @RequestParam(required=false) Long bookingId,
                           @RequestParam(defaultValue="") String outcome, Model model) {
        model.addAttribute("reportEnabled", true);
        model.addAttribute("eventId", eventId);
        model.addAttribute("bookingId", bookingId);
        model.addAttribute("outcome", outcome);
        Map<Long,String> names = new LinkedHashMap<>();
        model.addAttribute("names", names);
        model.addAttribute("entries", List.of());
        if (key.isBlank()) {
            model.addAttribute("error", "Activity unavailable. Configure BOOKING_ADMIN_KEY on both services.");
            return "bookings";
        }
        try {
            client.listEvents().forEach(e -> names.put(e.id(), e.name()));
            Entry[] log = rest.get().uri("/api/admin/booking-activity")
                    .header("X-Admin-Key", key).retrieve().body(Entry[].class);
            if (log == null) throw new RestClientException("Missing activity");
            Map<Long,Long> events = new HashMap<>();
            for (Entry e : log) {
                if (e.eventId()!=null && e.bookingId()!=null) events.put(e.bookingId(),e.eventId());
            }
            model.addAttribute("bookingEvents", events);
            model.addAttribute("entries", Arrays.stream(log)
                    .filter(e -> eventId == null || eventId.equals(e.eventId()) || eventId.equals(events.get(e.bookingId())))
                    .filter(e -> bookingId == null || bookingId.equals(e.bookingId()))
                    .filter(e -> outcome.isBlank() || outcome.equals(e.outcome())).toList());
        } catch (TicketingApiException | RestClientException ex) {
            model.addAttribute("error","Activity unavailable. Check the backend connection and admin key.");
        }
        return "bookings";
    }
}
