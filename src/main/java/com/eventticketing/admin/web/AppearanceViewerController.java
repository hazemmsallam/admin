package com.eventticketing.admin.web;

import com.eventticketing.admin.client.TicketingApiException;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.util.Set;

/** Only the renderer's module graph and texture, served inside the authenticated admin origin. */
@RestController
public class AppearanceViewerController {
    private static final MediaType JS = MediaType.parseMediaType("application/javascript");
    private static final Set<String> ASSETS = Set.of(
            "/studio-camera.js", "/studio-link.js", "/seat-input.js", "/stage-guide.js",
            "/seating-tiers.js", "/amman-theatre.js", "/venue/linen.png",
            "/vendor/three/OrbitControls.js", "/vendor/three/RoundedBoxGeometry.js",
            "/vendor/three/three.core.min.js", "/vendor/three/three.module.min.js");
    private final RestClient rest;

    public AppearanceViewerController(RestClient rest) {
        this.rest = rest;
    }

    @GetMapping("/viewer/v1/{*path}")
    public ResponseEntity<byte[]> asset(@PathVariable String path) {
        if (!ASSETS.contains(path)) return ResponseEntity.notFound().build();
        MediaType type = path.endsWith(".png") ? MediaType.IMAGE_PNG : JS;
        try {
            var asset = rest.get().uri("/viewer/v1" + path).retrieve().toEntity(byte[].class);
            if (!asset.getStatusCode().is2xxSuccessful() || !type.isCompatibleWith(asset.getHeaders().getContentType())
                    || asset.getBody() == null || asset.getBody().length > 4 * 1024 * 1024) {
                return ResponseEntity.status(502).build();
            }
            return ResponseEntity.ok().contentType(type).cacheControl(CacheControl.noStore())
                    .header("X-Content-Type-Options", "nosniff").body(asset.getBody());
        } catch (TicketingApiException | RestClientException ex) {
            return ResponseEntity.status(502).build();
        }
    }
}
