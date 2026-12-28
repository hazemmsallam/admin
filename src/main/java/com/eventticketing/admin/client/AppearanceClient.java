package com.eventticketing.admin.client;

import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

@Component
public class AppearanceClient {
    private final RestClient rest;
    private final AdminAccess access;

    public record Profile(String finish, String trim, String lighting, Integer intensity,
                          String upholstery, String stage) {}
    public record Appearance(Profile settings, Profile inherited, Long layoutId, String name) {}

    public AppearanceClient(RestClient rest, AdminAccess access) {
        this.rest = rest;
        this.access = access;
    }

    private String route(boolean event) {
        return event ? "/api/events/{id}/appearance" : "/api/halls/{id}/appearance";
    }

    public Appearance get(boolean event, long id) {
        return rest.get().uri(route(event), id).headers(access::authorize)
                .retrieve().body(Appearance.class);
    }

    public Appearance save(boolean event, long id, Profile profile) {
        return rest.put().uri(route(event), id).headers(access::authorize)
                .body(profile).retrieve().body(Appearance.class);
    }

    public Appearance clear(boolean event, long id) {
        return rest.delete().uri(route(event), id).headers(access::authorize)
                .retrieve().body(Appearance.class);
    }
}
