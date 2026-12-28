package com.eventticketing.admin.client;

import com.eventticketing.admin.client.dto.CreateEventRequest;
import com.eventticketing.admin.client.dto.EventResponse;
import com.eventticketing.admin.client.dto.EventSummaryResponse;
import com.eventticketing.admin.client.dto.SetEventPricingRequest;
import com.eventticketing.admin.client.dto.UpdateEventStatusRequest;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.util.List;

@Component
public class EventClient {
    private static final ParameterizedTypeReference<List<EventSummaryResponse>> EVENT_LIST =
            new ParameterizedTypeReference<>() {
            };
    private final RestClient rest;

    public EventClient(RestClient ticketingRestClient) {
        this.rest = ticketingRestClient;
    }

    public List<EventSummaryResponse> listEvents() {
        return rest.get().uri("/api/events").retrieve().body(EVENT_LIST);
    }

    public EventResponse getEvent(Long id) {
        return rest.get().uri("/api/events/{id}", id).retrieve().body(EventResponse.class);
    }

    public EventResponse createEvent(CreateEventRequest request) {
        return rest.post().uri("/api/events").body(request).retrieve().body(EventResponse.class);
    }

    public EventResponse updateEvent(Long id, CreateEventRequest request) {
        return rest.put().uri("/api/events/{id}", id).body(request).retrieve().body(EventResponse.class);
    }

    public EventResponse setPricing(Long id, SetEventPricingRequest request) {
        return rest.put().uri("/api/events/{id}/pricing", id).body(request).retrieve().body(EventResponse.class);
    }

    public EventResponse updateStatus(Long id, UpdateEventStatusRequest request) {
        return rest.patch().uri("/api/events/{id}/status", id).body(request).retrieve().body(EventResponse.class);
    }

    public void deleteEvent(Long id) {
        rest.delete().uri("/api/events/{id}", id).retrieve().toBodilessEntity();
    }
}
