package com.eventticketing.admin.client;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

@Component
public class AppearanceClient {
    private final RestClient rest;
    private final String adminKey;

    public record Profile(String finish, String trim, String lighting, Integer intensity,
                          String upholstery, String stage) {}
    public record Appearance(Profile settings, Profile inherited, Long layoutId, String name) {}

    public AppearanceClient(RestClient rest, @Value("${BOOKING_ADMIN_KEY:}") String adminKey) {
        this.rest = rest;
        this.adminKey = adminKey;
    }

    private String key() {
        if (adminKey.isBlank()) throw new TicketingApiException(503, "Appearance is not configured.");
        return adminKey;
    }

    private String route(boolean event) {
        return event ? "/api/events/{id}/appearance" : "/api/halls/{id}/appearance";
    }

    public Appearance get(boolean event, long id) {
        return rest.get().uri(route(event), id).header("X-Admin-Key", key())
                .retrieve().body(Appearance.class);
    }

    public Appearance save(boolean event, long id, Profile profile) {
        return rest.put().uri(route(event), id).header("X-Admin-Key", key())
                .body(profile).retrieve().body(Appearance.class);
    }

    public Appearance clear(boolean event, long id) {
        return rest.delete().uri(route(event), id).header("X-Admin-Key", key())
                .retrieve().body(Appearance.class);
    }
}
