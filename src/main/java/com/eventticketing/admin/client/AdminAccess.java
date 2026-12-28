package com.eventticketing.admin.client;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.stereotype.Component;

@Component
public final class AdminAccess {
    private final String key;

    public AdminAccess(@Value("${BOOKING_ADMIN_KEY:}") String key) {
        this.key = key;
    }

    public boolean configured() {
        return !key.isBlank();
    }

    // Never register this as a default header on the public REST client.
    void authorize(HttpHeaders headers) {
        if (!configured()) throw new TicketingApiException(503, "Admin link unavailable.");
        headers.set("X-Admin-Key", key);
    }
}
