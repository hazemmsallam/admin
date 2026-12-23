package com.eventticketing.admin.web;

import com.eventticketing.admin.client.TicketingApiException;
import com.fasterxml.jackson.databind.JsonNode;
import java.io.IOException;
import java.io.InputStream;
import java.util.Locale;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.AbstractResource;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.multipart.MultipartFile;

/** Keep hall video management on the authenticated admin origin. */
@RestController
@RequestMapping("/halls/{id}/video")
public class HallVideoController {
    private static final long MAX_BYTES = 30L * 1024 * 1024;
    private final RestClient rest;
    private final String key;

    public HallVideoController(RestClient rest, @Value("${BOOKING_ADMIN_KEY:}") String key) {
        this.rest = rest;
        this.key = key;
    }

    public record Link(String youtubeUrl) {}
    public record State(Map<String, String> video) {
        boolean isType(String type) { return video != null && type.equals(video.get("type")); }
    }

    @GetMapping
    public ResponseEntity<?> current(@PathVariable long id) {
        return forward(id, HttpMethod.GET, null, null);
    }

    @PutMapping(consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> link(@PathVariable long id, @RequestBody Link link) {
        if (link.youtubeUrl() == null || link.youtubeUrl().isBlank() || link.youtubeUrl().length() > 2048) {
            return error(400);
        }
        // The backend canonicalizes the YouTube URL. Never request it from this server.
        return forward(id, HttpMethod.PUT, MediaType.APPLICATION_JSON, new Link(link.youtubeUrl().strip()));
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<?> upload(@PathVariable long id, @RequestParam("file") MultipartFile file) {
        if (file.getSize() > MAX_BYTES) return error(413);
        String filename = file.getOriginalFilename();
        if (file.isEmpty() || filename == null || !filename.toLowerCase(Locale.ROOT).endsWith(".mp4")) {
            return error(400);
        }
        // Stream the file with a fixed name, independent of the browser's file path.
        var parts = new LinkedMultiValueMap<String, Object>();
        parts.add("file", new AbstractResource() {
            @Override public String getDescription() { return "Hall video"; }
            @Override public String getFilename() { return "venue.mp4"; }
            @Override public long contentLength() { return file.getSize(); }
            @Override public InputStream getInputStream() throws IOException { return file.getInputStream(); }
        });
        return forward(id, HttpMethod.POST, MediaType.MULTIPART_FORM_DATA, parts);
    }

    @DeleteMapping
    public ResponseEntity<?> clear(@PathVariable long id) {
        return forward(id, HttpMethod.DELETE, null, null);
    }

    private ResponseEntity<?> forward(long id, HttpMethod method, MediaType type, Object body) {
        if (id < 1) return error(400);
        if (key.isBlank()) return error(503);
        try {
            var request = rest.method(method).uri("/api/admin/halls/{id}/video", id)
                    .header("X-Admin-Key", key);
            if (body != null) request.contentType(type).body(body);
            JsonNode response = request.retrieve().body(JsonNode.class);
            State state = parse(response);
            if (state == null || (method == HttpMethod.DELETE && state.video() != null)
                    || (method == HttpMethod.PUT && !state.isType("YOUTUBE"))
                    || (method == HttpMethod.POST && !state.isType("SERVICE"))) return error(502);
            return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(state);
        } catch (TicketingApiException ex) {
            return error(ex.getStatus());
        } catch (RestClientResponseException ex) {
            return error(ex.getStatusCode().value());
        } catch (RestClientException ex) {
            return error(502);
        }
    }

    private static State parse(JsonNode response) {
        if (response == null || !response.has("video")) return null;
        JsonNode video = response.get("video");
        if (video.isNull()) return new State(null);
        String type = video.path("type").asText();
        String videoId = video.path("videoId").asText();
        String url = video.path("url").asText();
        if ("YOUTUBE".equals(type) && videoId.matches("[a-zA-Z0-9_-]{11}")) {
            return new State(Map.of("type", type, "videoId", videoId));
        }
        if ("SERVICE".equals(type) && url.matches("/uploads/[a-f0-9]{32}\\.mp4")) {
            return new State(Map.of("type", type, "url", url));
        }
        return null;
    }

    private static ResponseEntity<?> error(int status) {
        // Never relay backend diagnostics or credentials to the browser.
        int code = switch (status) {
            case 400, 404, 409, 413, 415, 422, 503 -> status;
            default -> 502;
        };
        return ResponseEntity.status(code).cacheControl(CacheControl.noStore()).build();
    }
}
