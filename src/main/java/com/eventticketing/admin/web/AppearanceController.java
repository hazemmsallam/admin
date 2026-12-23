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

    @GetMapping
    public String page(@PathVariable String scope, @PathVariable long id, Model model) {
        boolean event = "events".equals(scope);
        Appearance data = appearance.get(event, id);
        // A physical hall can have several saved layouts. An event keeps its own layout.
        model.addAttribute("hall", ticketing.getHall(data.layoutId()));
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
