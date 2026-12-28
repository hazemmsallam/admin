package com.eventticketing.admin.client;

import com.eventticketing.admin.client.dto.CreateOrganizerRequest;
import com.eventticketing.admin.client.dto.OrganizerResponse;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.util.List;

@Component
public class OrganizerClient {
    private static final ParameterizedTypeReference<List<OrganizerResponse>> ORGANIZER_LIST =
            new ParameterizedTypeReference<>() {
            };
    private final RestClient rest;

    public OrganizerClient(RestClient ticketingRestClient) {
        this.rest = ticketingRestClient;
    }

    public List<OrganizerResponse> listOrganizers() {
        return rest.get().uri("/api/organizers").retrieve().body(ORGANIZER_LIST);
    }

    public OrganizerResponse getOrganizer(Long id) {
        return rest.get().uri("/api/organizers/{id}", id).retrieve().body(OrganizerResponse.class);
    }

    public OrganizerResponse createOrganizer(CreateOrganizerRequest request) {
        return rest.post().uri("/api/organizers").body(request).retrieve().body(OrganizerResponse.class);
    }

    public OrganizerResponse updateOrganizer(Long id, CreateOrganizerRequest request) {
        return rest.put().uri("/api/organizers/{id}", id).body(request).retrieve().body(OrganizerResponse.class);
    }

    public void deleteOrganizer(Long id) {
        rest.delete().uri("/api/organizers/{id}", id).retrieve().toBodilessEntity();
    }
}
