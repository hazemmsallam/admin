package com.eventticketing.admin.client;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Locale;
import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

@Component
public class BookingReportClient {
    private final RestClient rest;
    private final AdminAccess access;

    public BookingReportClient(RestClient rest, AdminAccess access) {
        this.rest = rest;
        this.access = access;
    }

    public boolean configured() {
        return access.configured();
    }

    private static final DateTimeFormatter UTC =
            DateTimeFormatter.ofPattern("dd MMM yyyy · HH:mm", Locale.ENGLISH).withZone(ZoneOffset.UTC);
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

    public Report report(Long eventId, Long bookingId, String bookingStatus, String paymentStatus, int page) {
        return rest.get().uri(uri -> {
                uri.path("/api/admin/booking-report");
                if (eventId != null) uri.queryParam("eventId", eventId);
                if (bookingId != null) uri.queryParam("bookingId", bookingId);
                if (!bookingStatus.isEmpty()) uri.queryParam("bookingStatus", bookingStatus);
                if (!paymentStatus.isEmpty()) uri.queryParam("paymentStatus", paymentStatus);
                return uri.queryParam("page", page).build();
            }).headers(access::authorize).retrieve().body(Report.class);
    }

    // Pass through the public seat map's evolving geometry, but expose only the report's order fields.
    public record Snapshot(Instant asOf, JsonNode map, List<Order> bookings) {
        public boolean validFor(long eventId) {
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


    public Snapshot snapshot(long eventId) {
        return rest.get().uri("/api/admin/booking-report/live/{eventId}", eventId)
                    .headers(access::authorize).retrieve().body(Snapshot.class);
    }

    public record Entry(Instant at, String operation, String outcome, Long bookingId, Long eventId,
                        Integer quantity, String status, Integer httpStatus, String problem) {}

    public Entry[] activity() {
        return rest.get().uri("/api/admin/booking-activity")
                    .headers(access::authorize).retrieve().body(Entry[].class);
    }
}
