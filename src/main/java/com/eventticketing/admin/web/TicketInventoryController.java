package com.eventticketing.admin.web;

import com.eventticketing.admin.client.TicketInventoryClient;
import com.eventticketing.admin.client.TicketInventoryClient.Inventory;
import com.eventticketing.admin.client.TicketInventoryClient.Row;
import com.eventticketing.admin.client.TicketingApiException;
import com.eventticketing.admin.client.TicketingClient;
import jakarta.servlet.http.HttpSession;
import java.io.IOException;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.client.RestClientException;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.util.WebUtils;

@Controller
@RequestMapping("/events/{eventId}/ticket-inventory")
public class TicketInventoryController {
    private static final String PENDING = TicketInventoryController.class.getName() + ".pending";
    private static final String XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    private final TicketInventoryClient client;
    private final TicketingClient events;

    // Keep only a short-lived receipt in this authenticated session. The original File
    // stays in the browser and must be submitted again, unchanged, on confirmation.
    private record Pending(long eventId, UUID receipt, Instant expiresAt, byte[] digest, String token) {}
    public record Review(Inventory inventory, List<Row> rows, int matched,
                         List<String> missingLabels, UUID receipt) {}

    public TicketInventoryController(TicketInventoryClient client, TicketingClient events) {
        this.client = client;
        this.events = events;
    }

    @GetMapping
    public String page(@PathVariable long eventId, HttpSession session, Model model) {
        session.removeAttribute(PENDING);
        model.addAttribute("event", events.getEvent(eventId));
        try {
            model.addAttribute("inventory", client.inventory(eventId));
        } catch (TicketingApiException | RestClientException ex) {
            model.addAttribute("error", "Ticket inventory is unavailable. Check the backend and admin configuration.");
        }
        return "events/ticket-inventory";
    }

    @GetMapping("/template")
    public ResponseEntity<byte[]> template(@PathVariable long eventId) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .contentType(MediaType.parseMediaType(XLSX))
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"event-" + eventId + "-tickets.xlsx\"")
                .body(client.template(eventId));
    }

    @PostMapping(value="/preview", consumes=MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<Review> preview(@PathVariable long eventId, @RequestParam MultipartFile file,
                                          HttpSession session) throws IOException {
        session.removeAttribute(PENDING);
        byte[] bytes = workbook(file);
        var preview = client.preview(eventId, bytes);
        if (preview == null || preview.inventory() == null || preview.rows() == null) {
            throw new TicketingApiException(502, "Could not read the inventory preview.");
        }
        UUID receipt = null;
        if (preview.matched() > 0 && preview.previewToken() != null && !preview.previewToken().isBlank()
                && preview.inventory().blockReason() == null
                && preview.rows().stream().noneMatch(row -> row.error() != null && !row.error().isBlank())) {
            receipt = UUID.randomUUID();
            session.setAttribute(PENDING, new Pending(eventId, receipt, Instant.now().plusSeconds(600),
                    digest(bytes), preview.previewToken()));
        }
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(
                new Review(preview.inventory(), preview.rows(), preview.matched(), preview.missingLabels(), receipt));
    }

    @PostMapping(value="/confirm", consumes=MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<Inventory> confirm(@PathVariable long eventId, @RequestParam MultipartFile file,
            @RequestParam(defaultValue="") String receipt, @RequestParam(defaultValue="false") String verified,
            HttpSession session) throws IOException {
        byte[] bytes = workbook(file);
        Pending pending;
        synchronized (WebUtils.getSessionMutex(session)) {
            pending = (Pending) session.getAttribute(PENDING);
            if (!"true".equals(verified) || pending == null || pending.eventId() != eventId
                    || !pending.receipt().toString().equals(receipt)
                    || !pending.expiresAt().isAfter(Instant.now())
                    || !MessageDigest.isEqual(pending.digest(), digest(bytes))) {
                throw new TicketingApiException(409, "Preview this workbook again, then verify the assignments.");
            }
            session.removeAttribute(PENDING);
        }
        Inventory inventory = client.confirm(eventId, bytes, pending.token());
        if (inventory == null) throw new TicketingApiException(502, "Reload the event to verify the import.");
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(inventory);
    }

    private static byte[] workbook(MultipartFile file) throws IOException {
        if (file.isEmpty() || file.getSize() > 3L * 1024 * 1024 || file.getOriginalFilename() == null
                || !file.getOriginalFilename().toLowerCase(Locale.ROOT).endsWith(".xlsx")) {
            throw new TicketingApiException(400, "Choose a nonempty .xlsx file up to 3 MB.");
        }
        return file.getBytes();
    }

    private static byte[] digest(byte[] bytes) {
        try {
            return MessageDigest.getInstance("SHA-256").digest(bytes);
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException(ex);
        }
    }

    @ExceptionHandler(TicketingApiException.class)
    public ResponseEntity<Map<String,String>> apiError(TicketingApiException ex) {
        String message = ex.getStatus() >= 500 ? "Ticket service unavailable. Reload to check the current inventory."
                : ex.getMessage() == null ? "The workbook was rejected." : ex.getMessage();
        return ResponseEntity.status(ex.getStatus()).cacheControl(CacheControl.noStore()).body(Map.of("message", message));
    }

    @ExceptionHandler({RestClientException.class, IOException.class})
    public ResponseEntity<Map<String,String>> unavailable() {
        return ResponseEntity.status(502).cacheControl(CacheControl.noStore())
                .body(Map.of("message", "The request could not be completed. Reload to check the current inventory."));
    }
}
