package com.eventticketing.admin.web;

import com.eventticketing.admin.client.dto.HallResponse;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.test.web.client.match.MockRestRequestMatchers;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.client.RestClient;

import java.util.List;
import java.util.Map;
import java.util.stream.IntStream;

import static org.hamcrest.Matchers.containsString;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@WithMockUser
class HallGalleryTest {
    private static final String API = "https://gallery.invalid/api/halls/8";
    private static final String PATH = "/halls/8/images";
    private static final String A = "/uploads/" + "a".repeat(32) + ".jpg";
    private static final String B = "/uploads/" + "b".repeat(32) + ".webp";

    @TestConfiguration
    static class Fixture {
        @Bean RestClient.Builder fixtureBuilder() { return RestClient.builder().baseUrl("https://gallery.invalid"); }
        @Bean MockRestServiceServer server(RestClient.Builder builder) {
            return MockRestServiceServer.bindTo(builder).build();
        }
        @Bean @Primary RestClient fixtureClient(RestClient.Builder builder, MockRestServiceServer server) {
            return builder.build();
        }
    }

    @Autowired MockRestServiceServer backend;
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;

    @BeforeEach void reset() { backend.reset(); }
    @AfterEach void verify() { backend.verify(); }

    @Test void hallPhotosAreAvailableForGeneralAdmissionAndOlderResponsesAreEmpty() throws Exception {
        assertEquals(List.of(), json.readValue("{\"id\":8}", HallResponse.class).imageUrls());
        String hall = json.writeValueAsString(Map.of("id", 8, "name", "Auditorium", "seated", false,
                "imageUrls", List.of(A, B)));
        backend.expect(requestTo(API)).andRespond(withSuccess(hall, MediaType.APPLICATION_JSON));
        mvc.perform(get("/halls/8")).andExpect(status().isOk())
                .andExpect(content().string(containsString("id=\"hallGallery\"")))
                .andExpect(content().string(containsString("data-path=\"" + A + "\"")))
                .andExpect(content().string(containsString("data-save=\"" + PATH + "\"")));
    }

    @Test void seatedHallRendersBothLegacyAndConfiguredTables() throws Exception {
        String hall = """
                {"id":8,"name":"Dining","seated":true,"layoutWidth":800,"layoutHeight":600,
                 "seats":[{"id":11,"label":"A1","tableKey":"a"},{"id":12,"label":"A2"}],
                 "layoutObjects":[{"id":91,"label":"T1","objectType":"TABLE","shape":"RECTANGLE",
                   "sectionId":20,"tableKey":"a","sellingMode":"WHOLE_TABLE","ticketMode":"PER_TABLE",
                   "guestCapacity":1},{"id":92,"label":"T2","objectType":"TABLE","shape":"CIRCLE"}],
                 "sections":[],"stagePoints":[],"imageUrls":[]}
                """;
        backend.expect(requestTo(API)).andRespond(withSuccess(hall, MediaType.APPLICATION_JSON));
        mvc.perform(get("/halls/8")).andExpect(status().isOk())
                .andExpect(content().string(containsString("data-table-sales=\"true\"")))
                .andExpect(content().string(containsString("data-table-key=\"a\"")))
                .andExpect(content().string(containsString("data-selling-mode=\"WHOLE_TABLE\"")))
                .andExpect(content().string(containsString("data-label=\"A2\"")))
                .andExpect(content().string(containsString("data-label=\"T2\"")));
    }

    @Test void savesInOrderAndSupportsRemovingEveryImage() throws Exception {
        String ordered = json.writeValueAsString(Map.of("imageUrls", List.of(B, A)));
        String empty = "{\"imageUrls\":[]}";
        for (String payload : List.of(ordered, empty)) {
            String hall = "{\"id\":8,\"name\":\"Auditorium\"," + payload.substring(1);
            backend.expect(requestTo(API + "/images"))
                    .andExpect(MockRestRequestMatchers.method(HttpMethod.PUT))
                    .andExpect(MockRestRequestMatchers.content().json(payload, true))
                    .andRespond(withSuccess(hall, MediaType.APPLICATION_JSON));
        }
        for (String payload : List.of(ordered, empty)) {
            mvc.perform(post(PATH).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(payload))
                    .andExpect(status().isOk()).andExpect(content().json(payload, true));
        }
    }

    @Test void rejectsInvalidGalleryPathsAndMissingCsrfBeforeContactingApi() throws Exception {
        mvc.perform(post(PATH).contentType(MediaType.APPLICATION_JSON).content("{\"imageUrls\":[]}"))
                .andExpect(status().isForbidden());
        var tooMany = IntStream.range(0, 11).mapToObj(i -> "/uploads/%032x.png".formatted(i)).toList();
        for (var paths : List.of(List.of(A, A), List.of("https://elsewhere.invalid" + A),
                List.of("/uploads/../page"), List.of("/uploads/" + "c".repeat(32) + ".mp4"), tooMany)) {
            mvc.perform(post(PATH).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                    .content(json.writeValueAsString(Map.of("imageUrls", paths))))
                    .andExpect(status().isBadRequest());
        }
    }

    @Test void previewUsesOnlyAnUploadedImageFilename() throws Exception {
        backend.expect(requestTo("https://gallery.invalid" + A))
                .andRespond(withSuccess("photo", MediaType.IMAGE_JPEG));
        mvc.perform(get("/halls/images/" + A.substring("/uploads/".length())))
                .andExpect(status().isOk()).andExpect(content().contentType(MediaType.IMAGE_JPEG))
                .andExpect(content().string("photo"));
        mvc.perform(get("/halls/images/bad.svg")).andExpect(status().isNotFound());
    }
}
