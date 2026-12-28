package com.eventticketing.admin.web;

import com.eventticketing.admin.client.AdminAccess;
import com.eventticketing.admin.client.HallVideoClient;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.web.servlet.MultipartProperties;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.test.web.client.match.MockRestRequestMatchers;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.client.RestClient;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withBadRequest;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = "BOOKING_ADMIN_KEY=fixture-key")
@Import(TicketInventoryControllerTest.Fixture.class)
@AutoConfigureMockMvc
class HallVideoControllerTest {
    private static final String API = "https://inventory.invalid/api";
    private static final String PATH = "/halls/8/video";
    private static final String VIDEO = API + "/admin" + PATH;
    private static final String NONE = "{\"video\":null}";
    private static final String YOUTUBE = "{\"video\":{\"type\":\"YOUTUBE\",\"videoId\":\"abc123456_-\"}}";
    private static final String LINK = "{\"youtubeUrl\":\"https://youtu.be/abc123456_-\"}";
    private static final String SERVICE = """
            {"video":{"type":"SERVICE","url":"/uploads/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.mp4"}}
            """;

    @Autowired MockRestServiceServer backend;
    @Autowired MockMvc mvc;
    @Autowired RestClient rest;
    @Autowired MultipartProperties multipartProperties;

    @BeforeEach void reset() { backend.reset(); }
    @AfterEach void verify() { backend.verify(); }

    @Test void requiresLoginAndConfiguredServerKey() throws Exception {
        mvc.perform(get(PATH)).andExpect(status().is3xxRedirection());
        assertEquals(503, new HallVideoController(new HallVideoClient(rest, new AdminAccess(""))).current(8).getStatusCode().value());
    }

    @Test @WithMockUser void csrfProtectsAllChanges() throws Exception {
        mvc.perform(put(PATH).contentType(MediaType.APPLICATION_JSON).content(LINK)).andExpect(status().isForbidden());
        mvc.perform(multipart(PATH).file("file", new byte[]{1})).andExpect(status().isForbidden());
        mvc.perform(delete(PATH)).andExpect(status().isForbidden());
    }

    @Test @WithMockUser void discoverableFromHallListAndBesidePhotosWithoutASeatingPlan() throws Exception {
        String hall = "{\"id\":8,\"name\":\"Gala\",\"seated\":false,\"capacity\":200}";
        backend.expect(requestTo(API + "/halls")).andRespond(withSuccess("[" + hall + "]", MediaType.APPLICATION_JSON));
        backend.expect(requestTo(API + "/halls/8")).andRespond(withSuccess(hall, MediaType.APPLICATION_JSON));
        mvc.perform(get("/halls")).andExpect(status().isOk())
                .andExpect(content().string(containsString("/halls/8#hallVideo")));
        mvc.perform(get("/halls/8")).andExpect(status().isOk())
                .andExpect(content().string(containsString("id=\"hallGallery\"")))
                .andExpect(content().string(containsString("id=\"hallVideo\"")))
                .andExpect(content().string(containsString("data-api=\"" + PATH + "\"")))
                .andExpect(content().string(not(containsString("fixture-key"))));
    }

    @Test @WithMockUser void readsLinksAndClearsVideoForOneHall() throws Exception {
        backend.expect(requestTo(VIDEO)).andExpect(MockRestRequestMatchers.method(HttpMethod.GET))
                .andExpect(MockRestRequestMatchers.header("X-Admin-Key", "fixture-key"))
                .andRespond(withSuccess(SERVICE, MediaType.APPLICATION_JSON));
        backend.expect(requestTo(VIDEO)).andExpect(MockRestRequestMatchers.method(HttpMethod.PUT))
                .andExpect(MockRestRequestMatchers.header("X-Admin-Key", "fixture-key"))
                .andExpect(MockRestRequestMatchers.content().json(LINK, true))
                .andRespond(withSuccess(YOUTUBE, MediaType.APPLICATION_JSON));
        backend.expect(requestTo(VIDEO)).andExpect(MockRestRequestMatchers.method(HttpMethod.DELETE))
                .andExpect(MockRestRequestMatchers.header("X-Admin-Key", "fixture-key"))
                .andRespond(withSuccess(NONE, MediaType.APPLICATION_JSON));

        mvc.perform(get(PATH)).andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(content().json(SERVICE, true));
        mvc.perform(put(PATH).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(LINK))
                .andExpect(status().isOk()).andExpect(content().json(YOUTUBE, true));
        mvc.perform(delete(PATH).with(csrf())).andExpect(status().isOk()).andExpect(content().json(NONE, true));
    }

    @Test @WithMockUser void streamsTheMp4AsMultipartWithFixedFilename() throws Exception {
        backend.expect(requestTo(VIDEO)).andExpect(MockRestRequestMatchers.method(HttpMethod.POST))
                .andExpect(MockRestRequestMatchers.header("X-Admin-Key", "fixture-key"))
                .andExpect(MockRestRequestMatchers.content().contentTypeCompatibleWith(MediaType.MULTIPART_FORM_DATA))
                .andExpect(MockRestRequestMatchers.content().string(containsString("name=\"file\"")))
                .andExpect(MockRestRequestMatchers.content().string(containsString("filename=\"venue.mp4\"")))
                .andExpect(MockRestRequestMatchers.content().string(containsString("fixture-data")))
                .andRespond(withSuccess(SERVICE, MediaType.APPLICATION_JSON));
        var file = new MockMultipartFile("file", "myVenue.MP4", "video/mp4", "fixture-data".getBytes());
        mvc.perform(multipart(PATH).file(file).with(csrf()))
                .andExpect(status().isOk()).andExpect(content().json(SERVICE, true));
    }

    @Test @WithMockUser void videoAllowanceDoesNotRaiseTheImageLimit() throws Exception {
        assertEquals(30L * 1024 * 1024, multipartProperties.getMaxFileSize().toBytes());
        assertTrue(multipartProperties.getMaxRequestSize().toBytes() > multipartProperties.getMaxFileSize().toBytes());
        var oversized = new MockMultipartFile("file", "test.mp4", "video/mp4", new byte[]{1}) {
            @Override public long getSize() { return 30L * 1024 * 1024 + 1; }
        };
        var largeImage = new MockMultipartFile("file", "photo.png", "image/png", new byte[]{1}) {
            @Override public long getSize() { return 10L * 1024 * 1024 + 1; }
        };
        mvc.perform(multipart(PATH).file(oversized).with(csrf())).andExpect(status().isPayloadTooLarge());
        mvc.perform(multipart("/events/upload-image").file(largeImage).with(csrf()))
                .andExpect(status().isPayloadTooLarge());
        mvc.perform(multipart(PATH).file("file", new byte[0]).with(csrf())).andExpect(status().isBadRequest());
        mvc.perform(multipart(PATH).file(largeImage).with(csrf())).andExpect(status().isBadRequest());
    }

    @Test @WithMockUser void rejectsUnexpectedResponsesWithoutLeakingBackendDiagnostics() throws Exception {
        backend.expect(requestTo(VIDEO)).andRespond(withSuccess(
                "{\"video\":{\"type\":\"SERVICE\",\"url\":\"https://example.invalid/video.mp4\"}}",
                MediaType.APPLICATION_JSON));
        backend.expect(requestTo(VIDEO)).andRespond(withBadRequest().body("private error"));
        mvc.perform(get(PATH)).andExpect(status().isBadGateway()).andExpect(content().string(""));
        mvc.perform(put(PATH).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(LINK))
                .andExpect(status().isBadRequest()).andExpect(content().string(""));
    }
}
