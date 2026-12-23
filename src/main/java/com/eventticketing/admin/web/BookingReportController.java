package com.eventticketing.admin.web;

import com.eventticketing.admin.client.TicketingApiException;
import com.eventticketing.admin.client.TicketingClient;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

/** Current stored bookings. Operation attempts are a separate, short-lived timeline. */
@Controller
public class BookingReportController {
    private static final DateTimeFormatter UTC =
            DateTimeFormatter.ofPattern("dd MMM yyyy · HH:mm", Locale.ENGLISH).withZone(ZoneOffset.UTC);
    private final RestClient rest;
    private final TicketingClient client;
    private final String key;

    public record Breakdown(String status, long bookings, long quantity) {}

    public record Row(Long bookingId, Long eventId, String eventName, String bookingStatus, String paymentStatus,
                      int quantity, BigDecimal totalAmount, BigDecimal paymentAmount, Integer attempt, Instant createdAt,
                      Instant expiresAt, Instant confirmedAt, long issued, String issue) {
        public String created() { return UTC.format(createdAt); }
        public String expires() { return UTC.format(expiresAt); }
        public String confirmed() { return UTC.format(confirmedAt); }
    }

    public record Report(Instant asOf, int page, int pageSize, long total, long quantity,
                         long confirmedQuantity, BigDecimal paidAmount, List<Breakdown> byStatus, List<Row> rows) {
        public String updated() { return UTC.format(asOf); }
        public long pages() { return Math.ceilDiv(total, pageSize); }
        public long first() { return (long) page * pageSize + 1; }
        public long last() { return first() + rows.size() - 1; }
    }

    public BookingReportController(RestClient rest, TicketingClient client,
                                   @Value("${BOOKING_ADMIN_KEY:}") String key) {
        this.rest = rest;
        this.client = client;
        this.key = key;
    }

    @GetMapping("/bookings")
    public String report(@RequestParam(required=false) Long eventId,
                         @RequestParam(required=false) Long bookingId,
                         @RequestParam(defaultValue="") String bookingStatus,
                         @RequestParam(defaultValue="") String paymentStatus,
                         @RequestParam(defaultValue="0") int page, Model model) {
        var bookings = new LinkedHashMap<String,String>();
        bookings.put("CONFIRMED", "Confirmed");
        bookings.put("PENDING_PAYMENT", "Pending payment");
        bookings.put("EXPIRED", "Expired");
        bookings.put("CANCELLED", "Cancelled");
        var payments = new LinkedHashMap<String,String>();
        payments.put("NOT_STARTED", "Not attempted");
        payments.put("INITIATED", "Processing");
        payments.put("SUCCEEDED", "Succeeded");
        payments.put("FAILED", "Failed");
        payments.put("REFUND_PENDING", "Refund pending");
        payments.put("REFUNDED", "Refunded");
        payments.put("NEEDS_REVIEW", "Needs review");
        model.addAttribute("bookings", bookings);
        model.addAttribute("payments", payments);
        model.addAttribute("eventId", eventId);
        model.addAttribute("bookingId", bookingId);
        model.addAttribute("bookingStatus", bookingStatus);
        model.addAttribute("paymentStatus", paymentStatus);
        model.addAttribute("page", page);
        if (key.isBlank()) {
            model.addAttribute("error", "Booking reports are not configured on this server.");
            return "booking-report";
        }
        if (page < 0 || eventId != null && eventId < 1 || bookingId != null && bookingId < 1
                || !bookingStatus.isEmpty() && !bookings.containsKey(bookingStatus)
                || !paymentStatus.isEmpty() && !payments.containsKey(paymentStatus)) {
            model.addAttribute("error", "Invalid booking filters. Reset the filters and try again.");
            return "booking-report";
        }
        try {
            model.addAttribute("events", client.listEvents());
            Report report = rest.get().uri(uri -> {
                uri.path("/api/admin/booking-report");
                if (eventId != null) uri.queryParam("eventId", eventId);
                if (bookingId != null) uri.queryParam("bookingId", bookingId);
                if (!bookingStatus.isEmpty()) uri.queryParam("bookingStatus", bookingStatus);
                if (!paymentStatus.isEmpty()) uri.queryParam("paymentStatus", paymentStatus);
                return uri.queryParam("page", page).build();
            }).header("X-Admin-Key", key).retrieve().body(Report.class);
            if (report == null || report.pageSize() < 1 || report.rows() == null || report.byStatus() == null) {
                throw new RestClientException("Missing booking report");
            }
            // Keep all filter choices visible even if a group has no matches.
            Map<String,Breakdown> groups = new LinkedHashMap<>();
            bookings.keySet().forEach(status -> groups.put(status, new Breakdown(status,0,0)));
            report.byStatus().forEach(group -> groups.put(group.status(), group));
            model.addAttribute("groups", groups.values());
            model.addAttribute("report", report);
        } catch (TicketingApiException | RestClientException ex) {
            model.addAttribute("error", "Booking report unavailable. Check the backend and admin key, then refresh.");
        }
        return "booking-report";
    }
}
