package com.eventticketing.admin.client;

import com.eventticketing.admin.client.dto.CreateHallRequest;
import com.eventticketing.admin.client.dto.HallImages;
import com.eventticketing.admin.client.dto.HallLayout;
import com.eventticketing.admin.client.dto.HallResponse;
import com.eventticketing.admin.client.dto.HallSummaryResponse;
import com.eventticketing.admin.client.dto.UpdateHallRequest;
import com.eventticketing.admin.client.dto.UpdateHallSeatsRequest;
import com.eventticketing.admin.client.dto.UpdateSeatLayoutRequest;
import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.util.List;
import java.util.Map;

@Component
public class HallClient {
    private static final ParameterizedTypeReference<List<HallSummaryResponse>> HALL_LIST =
            new ParameterizedTypeReference<>() {
            };
    private static final ParameterizedTypeReference<List<HallLayout>> HALL_LAYOUTS =
            new ParameterizedTypeReference<>() {};
    private final RestClient rest;

    public HallClient(RestClient ticketingRestClient) {
        this.rest = ticketingRestClient;
    }

    public List<HallSummaryResponse> listHalls() {
        return rest.get().uri("/api/halls").retrieve().body(HALL_LIST);
    }

    public HallResponse getHall(Long id) {
        return rest.get().uri("/api/halls/{id}", id).retrieve().body(HallResponse.class);
    }

    public List<HallLayout> hallLayouts(Long id) {
        return rest.get().uri("/api/halls/{id}/layouts", id).retrieve().body(HALL_LAYOUTS);
    }

    public HallLayout createLayout(Long sourceId, String name, boolean makeDefault, boolean clone) {
        String path = clone ? "/api/halls/{id}/layouts/clone" : "/api/halls/{id}/layouts";
        return rest.post().uri(path, sourceId)
                .body(Map.of("name", name, "defaultLayout", makeDefault))
                .retrieve().body(HallLayout.class);
    }

    public void setDefaultLayout(Long id) {
        rest.put().uri("/api/halls/{id}/layouts/default", id).retrieve().toBodilessEntity();
    }

    public HallImages updateHallImages(Long id, HallImages request) {
        return rest.put().uri("/api/halls/{id}/images", id).body(request).retrieve().body(HallImages.class);
    }

    public byte[] getHallImage(String filename) {
        return rest.get().uri("/uploads/{filename}", filename).retrieve().body(byte[].class);
    }

    public HallResponse createHall(CreateHallRequest request) {
        return rest.post().uri("/api/halls").body(request).retrieve().body(HallResponse.class);
    }

    public HallResponse updateHall(Long id, UpdateHallRequest request) {
        return rest.put().uri("/api/halls/{id}", id).body(request).retrieve().body(HallResponse.class);
    }

    public HallResponse updateHallLayout(Long id, UpdateSeatLayoutRequest request) {
        return rest.put().uri("/api/halls/{id}/layout", id).body(request).retrieve().body(HallResponse.class);
    }

    public HallResponse updateHallSeats(Long id, UpdateHallSeatsRequest request) {
        return rest.put().uri("/api/halls/{id}/seats", id).body(request).retrieve().body(HallResponse.class);
    }

    public JsonNode previewAssignment(JsonNode draft) {
        return rest.post().uri("/api/halls/assignment-preview").body(draft).retrieve().body(JsonNode.class);
    }

    public void deleteHall(Long id) {
        rest.delete().uri("/api/halls/{id}/with-layouts", id).retrieve().toBodilessEntity();
    }
}
