package com.eventticketing.admin.client;

import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

@Component
public class HallVideoClient {
    private final RestClient rest;
    private final AdminAccess access;

    public HallVideoClient(RestClient rest, AdminAccess access) {
        this.rest = rest;
        this.access = access;
    }

    public JsonNode exchange(long hallId, HttpMethod method, MediaType type, Object body) {
        var request = rest.method(method).uri("/api/admin/halls/{id}/video", hallId)
                .headers(access::authorize);
        if (body != null) request.contentType(type).body(body);
        return request.retrieve().body(JsonNode.class);
    }
}
