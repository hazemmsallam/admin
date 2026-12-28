package com.eventticketing.admin.client;

import com.eventticketing.admin.client.dto.CreateLayoutPresetRequest;
import com.eventticketing.admin.client.dto.LayoutPresetResponse;
import com.eventticketing.admin.client.dto.LayoutPresetSummaryResponse;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.util.List;

@Component
public class LayoutPresetClient {
    private static final ParameterizedTypeReference<List<LayoutPresetSummaryResponse>> PRESET_LIST =
            new ParameterizedTypeReference<>() {
            };

    private final RestClient rest;

    public LayoutPresetClient(RestClient ticketingRestClient) {
        this.rest = ticketingRestClient;
    }

    public List<LayoutPresetSummaryResponse> listLayoutPresets() {
        return rest.get().uri("/api/layout-presets").retrieve().body(PRESET_LIST);
    }

    public LayoutPresetResponse getLayoutPreset(Long id) {
        return rest.get().uri("/api/layout-presets/{id}", id).retrieve().body(LayoutPresetResponse.class);
    }

    public LayoutPresetResponse createLayoutPreset(CreateLayoutPresetRequest request) {
        return rest.post().uri("/api/layout-presets").body(request).retrieve()
                .body(LayoutPresetResponse.class);
    }

    public void deleteLayoutPreset(Long id) {
        rest.delete().uri("/api/layout-presets/{id}", id).retrieve().toBodilessEntity();
    }
}
