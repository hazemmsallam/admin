package com.eventticketing.admin.client;

import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

@Component
public class ArchitectureClient {
    private final RestClient rest;
    private final AdminAccess access;

    public ArchitectureClient(RestClient rest, AdminAccess access) {
        this.rest = rest;
        this.access = access;
    }

    public record Model(String code, String displayName, String rendererKey, int rendererVersion,
                        String thumbnail, boolean enabled, java.util.Set<String> hallTypes) {}

    public Model[] list() {
        return rest.get().uri("/api/architecture-templates").retrieve().body(Model[].class);
    }

    public Model toggle(String code, boolean enabled) {
        return rest.put().uri("/api/architecture-templates/{code}/enabled/{enabled}", code, enabled)
                .headers(access::authorize).retrieve().body(Model.class);
    }
}
