package com.eventticketing.admin.web;

import com.eventticketing.admin.client.ImageUploadClient;
import com.eventticketing.admin.client.TicketingApiException;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseBody;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.Map;

@Controller
@RequestMapping("/events")
public class EventImageController {
    private final ImageUploadClient client;

    public EventImageController(ImageUploadClient client) {
        this.client = client;
    }

    /**
     * File picker in the event form posts here. Admin forwards the multipart to the backend's
     * uploads endpoint and returns the resulting URL so the browser can fill the imageUrl field
     * and show a preview. CSRF-protected like every other admin POST.
     */
    @PostMapping("/upload-image")
    @ResponseBody
    public ResponseEntity<Map<String, String>> uploadImage(@RequestParam("file") MultipartFile file) throws IOException {
        if (file == null || file.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Choose an image first."));
        }
        // The servlet accepts larger hall videos. Keep photos at the image API's 10 MiB limit.
        if (file.getSize() > 10L * 1024 * 1024) {
            return ResponseEntity.status(413).body(Map.of("error", "Choose an image up to 10 MB."));
        }
        try {
            Map<String, String> body = client.uploadImage(file.getBytes(),
                    file.getOriginalFilename() == null ? "upload" : file.getOriginalFilename(),
                    file.getContentType());
            return ResponseEntity.ok(body);
        } catch (TicketingApiException ex) {
            return ResponseEntity.status(ex.getStatus()).body(Map.of("error", ex.getMessage()));
        }
    }
}
