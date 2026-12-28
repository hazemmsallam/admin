package com.eventticketing.admin.web;

import com.eventticketing.admin.client.BookingReportClient.Report;
import com.eventticketing.admin.client.BookingReportClient;
import com.eventticketing.admin.client.BookingReportClient.Breakdown;
import com.eventticketing.admin.client.TicketingApiException;
import com.eventticketing.admin.client.EventClient;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.client.RestClientException;

/** Current stored bookings. Operation attempts are a separate, short-lived timeline. */
@Controller
public class BookingReportController {
    private final BookingReportClient reports;
    private final EventClient client;

    public BookingReportController(BookingReportClient reports, EventClient client) {
        this.reports = reports;
        this.client = client;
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
        if (!reports.configured()) {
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
            Report report = reports.report(eventId, bookingId, bookingStatus, paymentStatus, page);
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
