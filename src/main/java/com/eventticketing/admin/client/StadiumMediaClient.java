package com.eventticketing.admin.client;

import java.io.IOException;
import java.util.List;
import java.util.Map;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.client.ClientHttpResponse;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

@Component
public class StadiumMediaClient {
    private final RestClient rest;
    private final AdminAccess access;

    public StadiumMediaClient(RestClient rest, AdminAccess access) {
        this.rest = rest;
        this.access = access;
    }

    private static final String MEDIA = "/api/admin/layouts/{id}/stadium-media";

    public Map<?, ?> get(long id) {
        return rest.get().uri(MEDIA, id).headers(access::authorize).retrieve().body(Map.class);
    }

    public Map<?, ?> save(long id, Map<String, Object> media) {
        return rest.put().uri(MEDIA, id).headers(access::authorize).contentType(MediaType.APPLICATION_JSON)
                .body(media).retrieve().body(Map.class);
    }

    public Map<?, ?> upload(long id, Resource file, List<String> images) {
        var parts = new LinkedMultiValueMap<String, Object>();
        parts.add("file", file);
        var headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        parts.add("images", new HttpEntity<>(images, headers));
        return rest.post().uri(MEDIA, id).headers(access::authorize)
                .contentType(MediaType.MULTIPART_FORM_DATA).body(parts).retrieve().body(Map.class);
    }

    @FunctionalInterface
    public interface PreviewSink {
        void write(ClientHttpResponse response) throws IOException;
    }

    // Keep the response open only for the lifetime of this callback. Never buffer the complete video.
    public void preview(String filename, String range, PreviewSink sink) {
        var request = rest.get().uri("/uploads/{file}", filename);
        if (range != null && range.matches("bytes=[0-9]+-[0-9]*")) request.header(HttpHeaders.RANGE, range);
        request.exchange((req, res) -> {
            sink.write(res);
            return null;
        });
    }
}
