package com.eventticketing.admin.web;

import com.eventticketing.admin.service.ImportPreviewService;
import com.eventticketing.admin.client.TicketInventoryClient;
import com.eventticketing.admin.client.TicketInventoryClient.Inventory;
import com.eventticketing.admin.client.TicketInventoryClient.Row;
import com.eventticketing.admin.client.TicketingApiException;
import com.eventticketing.admin.client.EventClient;
import jakarta.servlet.http.HttpSession;
import java.io.IOException;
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
import org.springframework.web.bind.annotation.*;
import org.springframework.web.client.RestClientException;
import org.springframework.web.multipart.MultipartFile;

@Controller
@RequestMapping("/events/{eventId}/ticket-inventory")
public class TicketInventoryController {
    private static final String XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    private final TicketInventoryClient client;
    private final EventClient events;
    private final SessionImportReceipts receipts;
    private final ImportPreviewService approvals;

    // Keep only a short-lived receipt in this authenticated session. The original File
    // stays in the browser and must be submitted again, unchanged, on confirmation.
    public record Review(Inventory inventory, List<Row> rows, int matched,
                         List<String> missingLabels, UUID receipt) {}

    public TicketInventoryController(TicketInventoryClient client, EventClient events,
                                     SessionImportReceipts receipts, ImportPreviewService approvals) {
        this.client = client;
        this.events = events;
        this.receipts = receipts;
        this.approvals = approvals;
    }

    @GetMapping
    public String page(@PathVariable long eventId, HttpSession session, Model model) {
        receipts.replace(session, null);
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
        receipts.replace(session, null);
        byte[] bytes = workbook(file);
        var preview = client.preview(eventId, bytes);
        var pending = approvals.issue(eventId, bytes, preview);
        if (pending != null) receipts.replace(session, pending);
        UUID receipt = pending == null ? null : pending.receipt();
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(
                new Review(preview.inventory(), preview.rows(), preview.matched(), preview.missingLabels(), receipt));
    }

    @PostMapping(value="/confirm", consumes=MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<Inventory> confirm(@PathVariable long eventId, @RequestParam MultipartFile file,
            @RequestParam(defaultValue="") String receipt, @RequestParam(defaultValue="false") String verified,
            HttpSession session) throws IOException {
        byte[] bytes = workbook(file);
        String token = receipts.consume(session, eventId, bytes, receipt, "true".equals(verified));
        Inventory inventory = client.confirm(eventId, bytes, token);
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
