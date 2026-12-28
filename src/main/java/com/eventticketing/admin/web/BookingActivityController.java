package com.eventticketing.admin.web;

import com.eventticketing.admin.client.BookingReportClient.Entry;
import com.eventticketing.admin.client.BookingReportClient;
import java.util.*;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.client.RestClientException;
import com.eventticketing.admin.client.TicketingApiException;
import com.eventticketing.admin.client.EventClient;

@Controller
public class BookingActivityController {
    private final BookingReportClient reports;
    private final EventClient client;

    public BookingActivityController(BookingReportClient reports, EventClient client) {
        this.reports = reports;
        this.client = client;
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
        if (!reports.configured()) {
            model.addAttribute("error", "Activity unavailable. Configure BOOKING_ADMIN_KEY on both services.");
            return "bookings";
        }
        try {
            client.listEvents().forEach(e -> names.put(e.id(), e.name()));
            Entry[] log = reports.activity();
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
