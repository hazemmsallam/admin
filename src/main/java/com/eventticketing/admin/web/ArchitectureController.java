package com.eventticketing.admin.web;

import com.eventticketing.admin.client.TicketingApiException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.client.RestClient;

@RestController
@RequestMapping("/api/architecture-templates")
public class ArchitectureController {
    private final RestClient rest;
    private final String key;
    public record Model(String code, String displayName, String rendererKey, int rendererVersion,
                        String thumbnail, boolean enabled, java.util.Set<String> hallTypes) {}

    public ArchitectureController(RestClient rest, @Value("${BOOKING_ADMIN_KEY:}") String key) {
        this.rest = rest;
        this.key = key;
    }

    @GetMapping
    public ResponseEntity<Model[]> list() {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(
                rest.get().uri("/api/architecture-templates").retrieve().body(Model[].class));
    }

    @PutMapping("/{code:[A-Z][A-Z0-9_]*}/enabled/{enabled:true|false}")
    public Model toggle(@PathVariable String code, @PathVariable boolean enabled) {
        if (key.isBlank()) throw new TicketingApiException(503, "Admin link unavailable.");
        return rest.put().uri("/api/architecture-templates/{code}/enabled/{enabled}",code,enabled)
                .header("X-Admin-Key", key).retrieve().body(Model.class);
    }
}
