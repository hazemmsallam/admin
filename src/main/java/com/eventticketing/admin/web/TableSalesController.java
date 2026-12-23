package com.eventticketing.admin.web;

import com.eventticketing.admin.client.TicketInventoryClient;
import com.eventticketing.admin.client.TicketInventoryClient.TableOffer;
import com.eventticketing.admin.client.TicketInventoryClient.TableSettings;
import com.eventticketing.admin.client.TicketingApiException;
import com.eventticketing.admin.client.TicketingClient;
import java.math.BigDecimal;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.client.RestClientException;

@Controller
@RequestMapping("/events/{eventId}/tables")
public class TableSalesController {
    private final TicketInventoryClient inventory;
    private final TicketingClient events;

    public TableSalesController(TicketInventoryClient inventory, TicketingClient events) {
        this.inventory = inventory;
        this.events = events;
    }

    @GetMapping
    public String page(@PathVariable long eventId, Model model) {
        var event = events.getEvent(eventId);
        model.addAttribute("event", event);
        model.addAttribute("layoutsEnabled", true);
        Map<Long, BigDecimal> prices = new HashMap<>();
        if (event.pricing() != null) event.pricing().forEach(p -> prices.put(p.sectionId(), p.price()));
        model.addAttribute("prices", prices);
        try {
            var offers = inventory.tables(eventId);
            if (offers == null) throw new TicketingApiException(502, "Missing table settings.");
            var stock = !offers.isEmpty() && "DRAFT".equals(event.status()) ? inventory.inventory(eventId) : null;
            boolean editable = stock != null && !stock.external();
            model.addAttribute("editable", editable);
            model.addAttribute("groups", offers.stream().collect(Collectors.groupingBy(
                    TableOffer::sectionId, LinkedHashMap::new, Collectors.toList())));
        } catch (TicketingApiException | RestClientException ex) {
            model.addAttribute("error", "Could not load table settings. Check the backend and admin configuration.");
        }
        return "events/tables";
    }

    @PutMapping(consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<List<TableOffer>> save(@PathVariable long eventId, @RequestBody TableSettings settings) {
        if (settings.tables() == null) throw new TicketingApiException(400, "Missing table settings.");
        // Only the backend can atomically check draft status, ticket inventory and membership at save time.
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(inventory.replaceTableOverrides(eventId, settings));
    }

    @ExceptionHandler({TicketingApiException.class, RestClientException.class})
    public ResponseEntity<Map<String,String>> error(Exception ex) {
        int status = ex instanceof TicketingApiException api ? api.getStatus() : 502;
        String message = status >= 500 || ex.getMessage() == null
                ? "Could not confirm the update. Reload to check the current settings." : ex.getMessage();
        return ResponseEntity.status(status).cacheControl(CacheControl.noStore()).body(Map.of("message", message));
    }
}
