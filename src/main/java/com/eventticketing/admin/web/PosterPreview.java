package com.eventticketing.admin.web;

import com.eventticketing.admin.client.dto.HallImages;
import com.eventticketing.admin.config.TicketingProperties;
import org.springframework.stereotype.Component;

import java.net.URI;
import java.util.Locale;
import java.util.Set;

/** Render uploads via the authenticated admin origin while retaining the API URL for mobile. */
@Component
public class PosterPreview {
    private static final Set<String> LOCAL = Set.of("localhost", "127.0.0.1", "[::1]");
    private final String apiHost;

    public PosterPreview(TicketingProperties properties) {
        apiHost = URI.create(properties.baseUrl()).getHost();
    }

    public String url(String stored) {
        if (stored == null || stored.isBlank()) return null;
        try {
            URI uri = URI.create(stored.trim());
            String path = uri.getRawPath();
            if (!HallImages.accepts(path)) return stored;
            String host = uri.getHost();
            boolean upload = host == null
                    ? !uri.isAbsolute() && uri.getRawAuthority() == null
                    : host.equalsIgnoreCase(apiHost) || LOCAL.contains(host.toLowerCase(Locale.ROOT));
            return upload ? "/halls/images/" + path.substring("/uploads/".length()) : stored;
        } catch (IllegalArgumentException invalid) {
            return stored;
        }
    }
}
