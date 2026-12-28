package com.eventticketing.admin.web;

import com.eventticketing.admin.client.AdminAccess;
import com.eventticketing.admin.client.BookingReportClient;
import com.eventticketing.admin.client.EventClient;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.test.web.client.match.MockRestRequestMatchers;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.client.RestClient;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = "BOOKING_ADMIN_KEY=fixture-key")
@Import(TicketInventoryControllerTest.Fixture.class)
@AutoConfigureMockMvc
class LiveBookingControllerTest {
    private static final String API = "https://inventory.invalid/api";
    private static final String REPORT = API + "/admin/booking-report/live/8";
    private static final String EVENTS = "/bookings/live/events";
    private static final String SNAPSHOT = """
            {"asOf":"2026-12-20T10:35:03Z",
             "map":{"eventId":8,"seats":[{"seatId":123}],"sections":[],"stagePoints":[{"x":9,"y":5}]},
             "bookings":[{"bookingId":145,"bookingStatus":"PENDING_PAYMENT","paymentStatus":"NOT_STARTED",
             "quantity":3,"totalAmount":45.25,"expiresAt":"2026-12-20T10:42:00Z",
             "seatIds":[123],"generalAdmission":[{"sectionId":7,"quantity":2}],"email":"private-field"}]}
            """;

    @Autowired MockRestServiceServer backend;
    @Autowired MockMvc mvc;
    @Autowired RestClient rest;
    @Autowired EventClient client;

    @BeforeEach void reset() { backend.reset(); }
    @AfterEach void verify() { backend.verify(); }

    @Test void authenticationRequiredForPageAndData() throws Exception {
        mvc.perform(get("/bookings/live")).andExpect(status().is3xxRedirection());
        mvc.perform(get(EVENTS)).andExpect(status().is3xxRedirection());
        mvc.perform(get(EVENTS + "/8")).andExpect(status().is3xxRedirection());
    }

    @Test @WithMockUser void pageLoadsWithoutBackendCalls() throws Exception {
        mvc.perform(get("/bookings/live")).andExpect(status().isOk()).andExpect(view().name("booking-live"))
                .andExpect(content().string(not(containsString("fixture-key"))));
    }

    @Test @WithMockUser void seatActionsUseTheSameMapAndRequireCsrf() throws Exception {
        String path = "/events/8/seat-blocks";
        String target = "/bookings/live?eventId=8&mode=manage";
        mvc.perform(get(path)).andExpect(redirectedUrl(target));
        mvc.perform(post(path).param("seatIds","42").param("blocked","true"))
                .andExpect(status().isForbidden());
        for (boolean close : new boolean[]{true,false}) {
            backend.reset();
            backend.expect(requestTo(API + "/admin" + path))
                    .andExpect(MockRestRequestMatchers.method(org.springframework.http.HttpMethod.PUT))
                    .andExpect(MockRestRequestMatchers.header("X-Admin-Key", "fixture-key"))
                    .andExpect(MockRestRequestMatchers.content().json("{\"blocked\":" + close + ",\"seatIds\":[42,43]}"))
                    .andRespond(withSuccess("2", MediaType.APPLICATION_JSON));
            mvc.perform(post(path).with(csrf()).param("seatIds","42,43").param("blocked",String.valueOf(close)))
                    .andExpect(redirectedUrl(target)).andExpect(flash().attributeExists("success"));
            backend.verify();
        }
        backend.reset();
        backend.expect(requestTo(API + "/admin" + path)).andRespond(withServerError());
        mvc.perform(post(path).with(csrf()).param("seatIds","42").param("blocked","true"))
                .andExpect(redirectedUrl(target)).andExpect(flash().attributeExists("error"));
    }

    @Test @WithMockUser void liveSnapshotKeepsChairlessTableIdsAndRejectsInvalidIds() throws Exception {
        String tableOnly = SNAPSHOT.replace("\"seatIds\":[123]", "\"seatIds\":[],\"tableIds\":[42]");
        backend.expect(requestTo(REPORT)).andRespond(withSuccess(tableOnly, MediaType.APPLICATION_JSON));
        backend.expect(requestTo(REPORT)).andRespond(withSuccess(
                tableOnly.replace("[42]", "[-1]"), MediaType.APPLICATION_JSON));
        mvc.perform(get(EVENTS + "/8")).andExpect(status().isOk())
                .andExpect(jsonPath("$.bookings[0].tableIds[0]").value(42));
        mvc.perform(get(EVENTS + "/8")).andExpect(status().isBadGateway());
    }

    @Test @WithMockUser void listsUpcomingAndOngoingEventsWithoutExtraRequests() throws Exception {
        backend.expect(requestTo(API + "/events")).andRespond(withSuccess("""
                [{"id":8,"name":"Ongoing","status":"PUBLISHED","startAt":"2000-01-01T12:00:00Z",
                  "endAt":null,"hallId":1,"hallName":"Theatre","tagline":"private-field"},
                 {"id":9,"name":"Sold out","status":"SOLD_OUT","startAt":"2099-01-01T10:00:00Z",
                  "endAt":"2099-01-01T12:00:00Z","hallId":2,"hallName":"Stadium"},
                 {"id":10,"name":"Ended","status":"PUBLISHED","endAt":"2000-01-01T12:00:00Z"},
                 {"id":11,"name":"Draft","status":"DRAFT"},{"id":12,"name":"Off","status":"CANCELLED"}]
                """, MediaType.APPLICATION_JSON));
        mvc.perform(get(EVENTS)).andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].id").value(8))
                .andExpect(jsonPath("$[0].hall.id").value(1))
                .andExpect(jsonPath("$[0].hall.name").value("Theatre"))
                .andExpect(jsonPath("$[1].status").value("SOLD_OUT"))
                .andExpect(content().string(not(containsString("private-field"))));
    }

    @Test @WithMockUser void proxiesOnlyReportDataWithServerSideKey() throws Exception {
        backend.expect(requestTo(REPORT))
                .andExpect(MockRestRequestMatchers.header("X-Admin-Key", "fixture-key"))
                .andRespond(withSuccess(SNAPSHOT, MediaType.APPLICATION_JSON));
        mvc.perform(get(EVENTS + "/8").header("X-Admin-Key", "ignore-client-value"))
                .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.asOf").value("2026-12-20T10:35:03Z"))
                .andExpect(jsonPath("$.map.stagePoints[0].x").value(9))
                .andExpect(jsonPath("$.bookings[0].paymentStatus").value("NOT_STARTED"))
                .andExpect(jsonPath("$.bookings[0].seatIds[0]").value(123))
                .andExpect(jsonPath("$.bookings[0].generalAdmission[0].quantity").value(2))
                .andExpect(content().string(not(containsString("fixture-key"))))
                .andExpect(content().string(not(containsString("private-field"))));
    }

    @Test @WithMockUser void invalidIdAndMissingKeyMakeNoRequests() throws Exception {
        mvc.perform(get(EVENTS + "/0")).andExpect(status().isBadRequest());
        mvc.perform(get(EVENTS + "/-2")).andExpect(status().isBadRequest());
        var missingKey = new LiveBookingController(new BookingReportClient(rest, new AdminAccess("  ")), client).snapshot(8);
        assertEquals(HttpStatus.SERVICE_UNAVAILABLE, missingKey.getStatusCode());
        assertEquals("no-store", missingKey.getHeaders().getCacheControl());
    }

    @Test @WithMockUser void rejectsWrongEventAndIncompleteData() throws Exception {
        backend.expect(requestTo(REPORT)).andRespond(withSuccess(
                SNAPSHOT.replace("\"eventId\":8", "\"eventId\":9"), MediaType.APPLICATION_JSON));
        backend.expect(requestTo(REPORT)).andRespond(withSuccess(
                SNAPSHOT.replace("\"seatIds\"", "\"missing\""), MediaType.APPLICATION_JSON));
        backend.expect(requestTo(API + "/events")).andRespond(withSuccess("[null]", MediaType.APPLICATION_JSON));
        mvc.perform(get(EVENTS + "/8")).andExpect(status().isBadGateway());
        mvc.perform(get(EVENTS + "/8")).andExpect(status().isBadGateway());
        mvc.perform(get(EVENTS)).andExpect(status().isBadGateway());
    }

    @Test @WithMockUser void upstreamFailuresNeverLookLikeEmptyResultsOrLeakDetails() throws Exception {
        backend.expect(requestTo(API + "/events")).andRespond(withServerError().body("private-error"));
        backend.expect(requestTo(REPORT)).andRespond(withServerError().body("fixture-key"));
        mvc.perform(get(EVENTS)).andExpect(status().isBadGateway()).andExpect(content().string(""));
        mvc.perform(get(EVENTS + "/8")).andExpect(status().isBadGateway())
                .andExpect(header().string("Cache-Control", "no-store")).andExpect(content().string(""));
    }
}
