package com.eventticketing.admin.web;

import com.eventticketing.admin.client.TicketingApiException;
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

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.stringContainsInOrder;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@WithMockUser
class HallLayoutsTest {
    private static final String API = "https://layouts.invalid/api";
    private static final String HALL = """
            {"id":8,"name":"Palace","seated":true,"defaultLayoutId":9,"capacity":70}
            """;
    private static final String LAYOUT = """
            {"id":9,"hallId":8,"name":"Palace","layoutName":"Dinner","seated":true,"capacity":70,
             "seats":[],"layoutObjects":[],"sections":[{"id":17,"name":"Balcony","currency":"JOD"}]}
            """;
    private static final String SUMMARY = """
            {"id":9,"hallId":8,"name":"Dinner","defaultLayout":true,"seatCount":65,"tableCount":8,"capacity":70}
            """;
    private static final String LAYOUTS = "[{\"id\":8,\"hallId\":8,\"name\":\"Original layout\",\"inUse\":true}," + SUMMARY + "]";
    private static final String EVENT = """
            {"id":2,"name":"Recital","status":"DRAFT","hall":{"id":8,"name":"Palace","seated":true},
             "layoutId":9,"layoutName":"Dinner","pricing":[]}
            """;

    @TestConfiguration
    static class Fixture {
        @Bean RestClient.Builder builder() { return RestClient.builder().baseUrl("https://layouts.invalid"); }
        @Bean MockRestServiceServer server(RestClient.Builder builder) {
            return MockRestServiceServer.bindTo(builder).build();
        }
        @Bean @Primary RestClient fixtureClient(RestClient.Builder builder, MockRestServiceServer server) {
            return builder.build();
        }
    }

    @Autowired MockRestServiceServer backend;
    @Autowired MockMvc mvc;
    @BeforeEach void reset() { backend.reset(); }
    @AfterEach void verify() { backend.verify(); }

    private void read(String path, String response) {
        backend.expect(requestTo(API + path)).andExpect(method(HttpMethod.GET))
                .andRespond(withSuccess(response, MediaType.APPLICATION_JSON));
    }

    @Test void previewUploadedPostersThroughAdminWithoutChangingTheSavedUrl() throws Exception {
        String file = "0123456789abcdef0123456789abcdef.png";
        String saved = "http://localhost:8082/uploads/" + file;
        String preview = "src=\"/halls/images/" + file + "\"";
        String event = EVENT.replace("\"id\":2", "\"id\":2,\"imageUrl\":\"" + saved + "\"");
        read("/events", "[" + event + "]");
        read("/events/2", event);
        read("/events/2", event);
        read("/organizers", "[]");
        read("/halls", "[" + HALL + "]");
        mvc.perform(get("/events")).andExpect(content().string(containsString(preview)));
        mvc.perform(get("/events/2")).andExpect(content().string(containsString(preview)));
        mvc.perform(get("/events/2/edit")).andExpect(content().string(containsString(preview)))
                .andExpect(content().string(containsString("value=\"" + saved + "\"")));
    }

    @Test void relativePostersAndExternalImagesHaveSeparateSources() throws Exception {
        String file = "0123456789abcdef0123456789abcdef.webp";
        String upload = "/uploads/" + file;
        String external = "https://media.example.org" + upload;
        read("/events", "[{\"id\":2,\"imageUrl\":\"" + upload + "\"},{\"id\":3,\"imageUrl\":\"" + external + "\"}]");
        mvc.perform(get("/events")).andExpect(content().string(containsString("src=\"/halls/images/" + file + "\"")))
                .andExpect(content().string(containsString("src=\"" + external + "\"")));
    }

    @Test void pastEventsKeepTheirPublishedStatusAndShowThatSalesAreClosed() throws Exception {
        String ended = """
                {"id":2,"name":"Recital","status":"PUBLISHED","endAt":"2000-01-01T00:00:00Z"}
                """;
        String future = """
                {"id":3,"name":"Exhibition","status":"PUBLISHED","endAt":"2100-01-01T00:00:00Z"}
                """;
        read("/events", "[" + ended + "," + future + "," + EVENT + "]");
        read("/events/2", ended);
        read("/events/3", future);
        mvc.perform(get("/events")).andExpect(view().name("events/list"))
                .andExpect(content().string(containsString("data-status=\"PUBLISHED\"")))
                .andExpect(result -> org.junit.jupiter.api.Assertions.assertEquals(1,
                        result.getResponse().getContentAsString().split("Ended · sales closed", -1).length - 1));
        mvc.perform(get("/events/2")).andExpect(view().name("events/view"))
                .andExpect(content().string(containsString(">PUBLISHED</span>")))
                .andExpect(content().string(containsString("Ended · sales closed")))
                .andExpect(content().string(containsString("2000-01-01T00:00:00Z")));
        mvc.perform(get("/events/3")).andExpect(view().name("events/view"))
                .andExpect(content().string(not(containsString("Ended · sales closed"))));
    }

    @Test void hallCatalogOpensDefaultButMetadataBelongsToParent() throws Exception {
        read("/halls", "[" + HALL + "]");
        mvc.perform(get("/halls")).andExpect(status().isOk())
                .andExpect(content().string(containsString("href=\"/halls/9\"")))
                .andExpect(content().string(containsString("/halls/8/edit")));
        backend.verify();
        backend.reset();
        read("/halls/9", LAYOUT);
        read("/halls/9/layouts", LAYOUTS);
        mvc.perform(get("/halls/9")).andExpect(status().isOk())
                .andExpect(content().string(containsString("/halls/8/images")))
                .andExpect(content().string(containsString("/halls/8/video")))
                .andExpect(content().string(containsString("/halls/9/seats")))
                .andExpect(content().string(containsString("/halls/8/layouts/default")))
                .andExpect(content().string(not(containsString("/halls/9/layouts/default"))))
                .andExpect(content().string(containsString("/halls/9/layouts/clone")))
                .andExpect(content().string(containsString("In use")));
    }

    @Test void sectionNamesAreTextInEmbeddedJson() throws Exception {
        read("/halls/9", LAYOUT.replace("Balcony", "Balcony <A> & B"));
        read("/halls/9/layouts", LAYOUTS);
        mvc.perform(get("/halls/9")).andExpect(status().isOk())
                .andExpect(content().string(containsString("Balcony \\u003cA\\u003e \\u0026 B")));
    }

    @Test void copyTargetsTheSpecificSourceAndOpensItsNewEditor() throws Exception {
        backend.expect(requestTo(API + "/halls/8/layouts/clone")).andExpect(method(HttpMethod.POST))
                .andExpect(MockRestRequestMatchers.content().json("{\"name\":\"Dinner\",\"defaultLayout\":true}"))
                .andRespond(withSuccess(SUMMARY, MediaType.APPLICATION_JSON));
        mvc.perform(post("/halls/8/layouts/clone").with(csrf()).param("name"," Dinner ").param("defaultLayout","true"))
                .andExpect(redirectedUrl("/halls/9?edit=true"));
    }

    @Test void createBlankAndSetDefaultAreSeparateOperations() throws Exception {
        backend.expect(requestTo(API + "/halls/8/layouts")).andExpect(method(HttpMethod.POST))
                .andExpect(MockRestRequestMatchers.content().json("{\"name\":\"Dinner\",\"defaultLayout\":false}"))
                .andRespond(withSuccess(SUMMARY, MediaType.APPLICATION_JSON));
        backend.expect(requestTo(API + "/halls/9/layouts/default")).andExpect(method(HttpMethod.PUT))
                .andRespond(withSuccess(SUMMARY, MediaType.APPLICATION_JSON));
        mvc.perform(post("/halls/8/layouts").with(csrf()).param("name","Dinner"))
                .andExpect(redirectedUrl("/halls/9?edit=true"));
        mvc.perform(post("/halls/9/layouts/default").with(csrf())).andExpect(redirectedUrl("/halls/9"));
    }

    @Test void invalidNamesAndMissingCsrfNeverReachBackend() throws Exception {
        mvc.perform(post("/halls/8/layouts/clone").with(csrf()).param("name","  "))
                .andExpect(redirectedUrl("/halls/8")).andExpect(flash().attributeExists("error"));
        mvc.perform(post("/halls/8/layouts/default")).andExpect(status().isForbidden());
    }

    @Test void editKeepsExplicitLayoutAndLoadsOnlySelectedHallOptions() throws Exception {
        read("/events/2", EVENT);
        read("/organizers", "[]");
        read("/halls", "[" + HALL + "]");
        read("/halls/8/layouts", LAYOUTS);
        mvc.perform(get("/events/2/edit")).andExpect(status().isOk())
                .andExpect(content().string(containsString("data-initial=\"9\"")))
                .andExpect(content().string(containsString("data-layouts-url=\"/halls/8/layouts\"")));
        mvc.perform(get("/halls/8/layouts")).andExpect(status().isOk())
                .andExpect(jsonPath("$[1].id").value(9)).andExpect(jsonPath("$[1].defaultLayout").value(true));
    }

    @Test void editPublishedEventPinsExistingLayout() throws Exception {
        read("/events/2", EVENT.replace("DRAFT", "PUBLISHED"));
        read("/organizers", "[]");
        read("/halls", "[" + HALL + "]");
        mvc.perform(get("/events/2/edit")).andExpect(status().isOk())
                .andExpect(content().string(containsString("name=\"layoutId\" value=\"9\"")))
                .andExpect(content().string(containsString("Only drafts can switch")));
    }

    @Test void assignedInventoryPinsTheActualDraftLayoutButKeepsEventDetailsEditable() throws Exception {
        String locked = EVENT.replace("\"pricing\":[]", """
                "layoutEdit":{"blockReason":"Tickets are assigned.","importedTickets":true},"pricing":[]
                """);
        read("/events/2", locked);
        read("/organizers", "[]");
        read("/halls", "[" + HALL + "]");
        read("/events/2", locked);
        backend.expect(requestTo(API + "/events/2")).andExpect(method(HttpMethod.PUT))
                .andExpect(MockRestRequestMatchers.content().json("{\"hallId\":8,\"layoutId\":9,\"name\":\"New name\"}"))
                .andRespond(withSuccess(locked, MediaType.APPLICATION_JSON));
        mvc.perform(get("/events/2/edit")).andExpect(status().isOk())
                .andExpect(content().string(containsString("Tickets are assigned.")))
                .andExpect(content().string(containsString("name=\"layoutId\" value=\"9\"")))
                .andExpect(content().string(not(containsString("id=\"layoutId\""))));
        mvc.perform(editRequest("9")).andExpect(redirectedUrl("/events/2"));
    }

    private static org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder editRequest(String layout) {
        return post("/events/2").with(csrf()).param("hallId","8").param("layoutId",layout)
                .param("name","New name").param("organizerId","3").param("startAt","2027-03-02T12:00")
                .param("endAt","2027-03-02T14:00");
    }

    @Test void emptyStockAllowsConfirmedSwitchOnlyAfterReviewOfCurrentPriceCount() throws Exception {
        String draft = EVENT.replace("\"pricing\":[]", """
                "layoutEdit":{"importedTickets":true,"tableOverrides":0},"pricing":[{"sectionId":17,"price":35}]
                """);
        for (int i=0; i<2; i++) {
            read("/events/2", draft);
            read("/organizers", "[]");
            read("/halls", "[" + HALL + "]");
        }
        read("/events/2", draft);
        backend.expect(requestTo(API + "/events/2")).andExpect(method(HttpMethod.PUT))
                .andExpect(MockRestRequestMatchers.content().json("{\"hallId\":8,\"layoutId\":8}"))
                .andRespond(withSuccess(draft, MediaType.APPLICATION_JSON));
        for (String stale : new String[]{"", "9:0:0:8:8"}) {
            mvc.perform(editRequest("8").param("layoutConfirmation", stale))
                    .andExpect(view().name("events/form"))
                    .andExpect(content().string(containsString("confirm the switch")))
                    .andExpect(content().string(containsString("data-price-count=\"1\"")))
                    .andExpect(content().string(containsString("data-imported=\"true\"")));
        }
        mvc.perform(editRequest("8").param("layoutConfirmation", "9:1:0:8:8"))
                .andExpect(redirectedUrl("/events/2"));
    }

    @Test void newEventSubmitsBothIdsOrLeavesTheDefaultToTheApi() throws Exception {
        backend.expect(requestTo(API + "/events")).andExpect(method(HttpMethod.POST))
                .andExpect(MockRestRequestMatchers.content().json("{\"hallId\":8,\"layoutId\":9}"))
                .andRespond(withSuccess(EVENT, MediaType.APPLICATION_JSON));
        backend.expect(requestTo(API + "/events")).andExpect(method(HttpMethod.POST))
                .andExpect(MockRestRequestMatchers.content().json("{\"hallId\":8,\"layoutId\":null}"))
                .andRespond(withSuccess(EVENT, MediaType.APPLICATION_JSON));
        for (String layoutId : new String[]{"9",""}) {
            mvc.perform(post("/events").with(csrf()).param("hallId","8").param("layoutId", layoutId)
                            .param("name","Recital").param("organizerId","3").param("startAt","2027-03-02T12:00")
                            .param("endAt","2027-03-02T14:00")).andExpect(redirectedUrl("/events/2"));
        }
    }

    @Test void pricingUsesPinnedLayoutForReadAndWrite() throws Exception {
        read("/events/2", EVENT);
        read("/halls/9", LAYOUT);
        read("/events/2", EVENT);
        read("/halls/9", LAYOUT);
        backend.expect(requestTo(API + "/events/2/pricing")).andExpect(method(HttpMethod.PUT))
                .andRespond(withSuccess(EVENT, MediaType.APPLICATION_JSON));
        mvc.perform(get("/events/2/pricing")).andExpect(status().isOk())
                .andExpect(content().string(containsString("(JOD)")))
                .andExpect(content().string(not(containsString("sections[0].currency"))))
                .andExpect(content().string(containsString("Balcony")))
                .andExpect(content().string(containsString("/halls/9")));
        mvc.perform(post("/events/2/pricing").with(csrf()).param("sections[0].sectionId","17")
                .param("sections[0].price","20")).andExpect(redirectedUrl("/events/2"));
    }

    @Test void pricingAndEventSummaryUseTheSameNumericSectionOrderAndKeepEachPriceOnItsId() throws Exception {
        String layout = """
                {"id":9,"name":"Palace","sections":[
                  {"id":4,"name":"Block 10","bookingMode":"SEATED"},
                  {"id":7,"name":"Hidden","bookingMode":"EMPTY"},
                  {"id":20,"name":"Block ٢","bookingMode":"GENERAL_ADMISSION"},
                  {"id":16,"name":"Block 2","bookingMode":"SEATED"},
                  {"id":22,"name":"Block ١","bookingMode":"SEATED"}]}
                """;
        String priced = EVENT.replace("\"pricing\":[]", """
                "pricing":[{"sectionId":20,"sectionName":"Block ٢","price":45},
                           {"sectionId":4,"sectionName":"Block 10","price":90},
                           {"sectionId":16,"sectionName":"Block 2","price":30},
                           {"sectionId":22,"sectionName":"Block ١","price":15}]
                """);
        read("/events/2", priced);
        read("/halls/9", layout);
        read("/events/2", priced);
        mvc.perform(get("/events/2/pricing")).andExpect(status().isOk())
                .andExpect(content().string(not(containsString("Hidden"))))
                .andExpect(content().string(stringContainsInOrder(
                        "data-section-id=\"22\"", "value=\"15\"",
                        "data-section-id=\"16\"", "value=\"30\"",
                        "data-section-id=\"20\"", "General admission", "value=\"45\"",
                        "data-section-id=\"4\"", "value=\"90\"")));
        mvc.perform(get("/events/2")).andExpect(status().isOk())
                .andExpect(content().string(stringContainsInOrder("data-section-id=\"22\"",
                        "data-section-id=\"16\"", "data-section-id=\"20\"", "data-section-id=\"4\"")));
    }

    @Test void rejectedPricesKeepDraftValuesByIdAndRestoreNamesAndAdmissionModesFromTheLayout() throws Exception {
        String layout = """
                {"id":9,"name":"Palace","sections":[
                  {"id":3,"name":"A10","bookingMode":"SEATED"},
                  {"id":7,"name":"A2","bookingMode":"GENERAL_ADMISSION"}]}
                """;
        read("/events/2", EVENT.replace("\"pricing\":[]", "\"pricing\":[{\"sectionId\":7,\"price\":50}]"));
        read("/halls/9", layout);
        backend.expect(requestTo(API + "/events/2/pricing")).andExpect(method(HttpMethod.PUT))
                .andExpect(MockRestRequestMatchers.content().json("""
                        {"prices":[{"sectionId":3,"price":25.5}]}
                        """))
                .andRespond(request -> { throw new TicketingApiException(422, "Missing price"); });
        mvc.perform(post("/events/2/pricing").with(csrf())
                        .param("sections[0].sectionId","3").param("sections[0].price","25.5")
                        .param("sections[0].name","Stale label")
                        .param("sections[1].sectionId","7").param("sections[1].price",""))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("Missing price")))
                .andExpect(content().string(not(containsString("Stale label"))))
                .andExpect(content().string(not(containsString("value=\"50\""))))
                .andExpect(content().string(stringContainsInOrder("data-section-id=\"7\"", "A2",
                        "General admission", "sections[0].price", "data-section-id=\"3\"", "A10",
                        "sections[1].price", "value=\"25.5\"")));
    }

    @Test void forwardsOnlyTheSpecificSurfaceDeletionTheEditorConfirmed() throws Exception {
        String request = """
                {"layoutWidth":900,"layoutHeight":600,"seats":[],"sections":[],"stands":[],"layoutObjects":[],
                 "confirmedRemovedSurfaceKeys":["s1","s7"]}
                """;
        backend.expect(requestTo(API + "/halls/9/seats")).andExpect(method(HttpMethod.PUT))
                .andExpect(MockRestRequestMatchers.content().json(request))
                .andExpect(MockRestRequestMatchers.jsonPath("$.confirmTableChanges").doesNotExist())
                .andRespond(withSuccess(LAYOUT, MediaType.APPLICATION_JSON));
        mvc.perform(post("/halls/9/seats").with(csrf()).contentType(MediaType.APPLICATION_JSON).content(request))
                .andExpect(status().isOk());
    }

    @Test void seatEditorForwardsConfirmationOnlyOnAnExplicitSecondRequest() throws Exception {
        String warning = "Confirm table changes: Table 4 affects Recital. Check ticket settings.";
        String draft = """
                {"layoutWidth":900,"layoutHeight":600,"seats":[],
                 "layoutObjects":[{"id":4,"label":"4","sellingMode":"WHOLE_TABLE"}]}
                """;
        backend.expect(requestTo(API + "/halls/9/seats")).andExpect(method(HttpMethod.PUT))
                .andExpect(MockRestRequestMatchers.content().json(draft))
                .andExpect(MockRestRequestMatchers.jsonPath("$.confirmTableChanges").doesNotExist())
                .andExpect(MockRestRequestMatchers.jsonPath("$.confirmedRemovedSurfaceKeys").doesNotExist())
                .andRespond(request -> { throw new TicketingApiException(422, warning); });
        backend.expect(requestTo(API + "/halls/9/seats")).andExpect(method(HttpMethod.PUT))
                .andExpect(MockRestRequestMatchers.content().json(draft))
                .andExpect(MockRestRequestMatchers.jsonPath("$.confirmTableChanges").value(true))
                .andRespond(withSuccess(LAYOUT, MediaType.APPLICATION_JSON));
        mvc.perform(post("/halls/9/seats").with(csrf()).contentType(MediaType.APPLICATION_JSON).content(draft))
                .andExpect(status().isUnprocessableEntity()).andExpect(content().string(warning));
        mvc.perform(post("/halls/9/seats").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content(draft.replace("\"seats\":[]", "\"seats\":[],\"confirmTableChanges\":true")))
                .andExpect(status().isOk()).andExpect(jsonPath("$.id").value(9));
    }
}
