package com.eventticketing.admin.client;

import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

@Component
public class ViewerAssetClient {
    private final RestClient rest;

    public ViewerAssetClient(RestClient rest) {
        this.rest = rest;
    }

    public ResponseEntity<byte[]> fetch(String path) {
        return rest.get().uri("/viewer/v1" + path).retrieve().toEntity(byte[].class);
    }
}
