package com.eventticketing.admin.web;

import com.eventticketing.admin.client.AppearanceClient;
import com.eventticketing.admin.client.AppearanceClient.Appearance;
import com.eventticketing.admin.client.AppearanceClient.Profile;
import com.eventticketing.admin.client.TicketingApiException;
import com.eventticketing.admin.client.TicketingClient;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.client.RestClientException;

import java.util.Map;

@Controller
@RequestMapping("/{scope:halls|events}/{id}/appearance")
public class AppearanceController {
    private final AppearanceClient appearance;
    private final TicketingClient ticketing;

    public AppearanceController(AppearanceClient appearance, TicketingClient ticketing) {
        this.appearance = appearance;
        this.ticketing = ticketing;
    }

    @org.springframework.beans.factory.annotation.Autowired
    private org.springframework.web.client.RestClient mediaClient;
    @org.springframework.beans.factory.annotation.Value("${BOOKING_ADMIN_KEY:}")
    private String mediaKey;

    @PutMapping(value="/stadium-media", consumes=MediaType.APPLICATION_JSON_VALUE)
    @ResponseBody
    public Map<?,?> saveMedia(@PathVariable long id, @PathVariable String scope, @RequestBody Map<String,Object> media) {
        if (!"halls".equals(scope)) throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.NOT_FOUND);
        return mediaClient.put().uri("/api/admin/layouts/{id}/stadium-media",id)
                .header("X-Admin-Key", mediaKey).contentType(MediaType.APPLICATION_JSON)
                .body(media).retrieve().body(Map.class);
    }

    @PostMapping(value="/stadium-media", consumes=MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseBody
    public Map<?,?> uploadMedia(@PathVariable long id, @PathVariable String scope,
                                @RequestPart("file") org.springframework.web.multipart.MultipartFile file,
                                @RequestPart("images") java.util.List<String> images) {
        if (!"halls".equals(scope)) throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.NOT_FOUND);
        var parts = new org.springframework.util.LinkedMultiValueMap<String,Object>();
        parts.add("file", file.getResource());
        var headers = new org.springframework.http.HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        parts.add("images", new org.springframework.http.HttpEntity<>(images, headers));
        return mediaClient.post().uri("/api/admin/layouts/{id}/stadium-media",id)
                .header("X-Admin-Key",mediaKey).contentType(MediaType.MULTIPART_FORM_DATA)
                .body(parts).retrieve().body(Map.class);
    }

    @GetMapping("/stadium-media/{file:stadium-[a-f0-9]{32}[.]mp4}")
    public void preview(@PathVariable String file, @RequestHeader(value="Range",required=false) String range,
                        jakarta.servlet.http.HttpServletResponse out) {
        var request = mediaClient.get().uri("/uploads/{file}",file);
        if (range != null && range.matches("bytes=[0-9]+-[0-9]*")) request.header("Range",range);
        request.exchange((req,res) -> {
            out.setStatus(res.getStatusCode().value());
            if (res.getStatusCode().is2xxSuccessful()) {
                out.setContentType("video/mp4");
                for (String header : java.util.List.of("Content-Range","Content-Length","Accept-Ranges")) {
                    String value = res.getHeaders().getFirst(header);
                    if (value != null) out.setHeader(header,value);
                }
                res.getBody().transferTo(out.getOutputStream());
            }
            return null;
        });
    }

    @GetMapping
    public String page(@PathVariable String scope, @PathVariable long id, Model model) {
        boolean event = "events".equals(scope);
        Appearance data = appearance.get(event, id);
        // A physical hall can have several saved layouts. An event keeps its own layout.
        var hall = ticketing.getHall(data.layoutId());
        model.addAttribute("hall", hall);
        if ("STADIUM".equals(hall.hallType())) {
            model.addAttribute("stadiumMedia", mediaClient.get().uri("/api/admin/layouts/{id}/stadium-media", data.layoutId())
                    .header("X-Admin-Key", mediaKey).retrieve().body(Map.class));
        }
        model.addAttribute("eventScope", event);
        model.addAttribute("appearance", data);
        model.addAttribute("back", "/" + scope + "/" + id);
        return "appearance";
    }

    @PutMapping(consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<Appearance> save(@PathVariable String scope, @PathVariable long id,
                                           @RequestBody Profile profile) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(appearance.save("events".equals(scope), id, profile));
    }

    @DeleteMapping
    public ResponseEntity<Appearance> clear(@PathVariable String scope, @PathVariable long id) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(appearance.clear("events".equals(scope), id));
    }

    @ExceptionHandler({TicketingApiException.class, RestClientException.class})
    public Object error(Exception error, Model model, jakarta.servlet.http.HttpServletRequest request) {
        int status = error instanceof TicketingApiException api ? api.getStatus() : 502;
        String message = status >= 500 || error.getMessage() == null
                ? "The appearance service is unavailable. Reload to check the saved settings." : error.getMessage();
        if ("GET".equals(request.getMethod())) {
            model.addAttribute("errorTitle", "Could not load appearance");
            model.addAttribute("errorMessage", message);
            return "error";
        }
        return ResponseEntity.status(status).cacheControl(CacheControl.noStore()).body(Map.of("message", message));
    }
}
