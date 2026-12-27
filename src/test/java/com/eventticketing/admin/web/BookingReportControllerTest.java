package com.eventticketing.admin.web;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.test.web.servlet.MockMvc;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = "BOOKING_ADMIN_KEY=fixture-key")
@Import(TicketInventoryControllerTest.Fixture.class)
@AutoConfigureMockMvc
class BookingReportControllerTest {
    private static final String API = "https://inventory.invalid/api";
    private static final String REPORT = API + "/admin/booking-report?";
    private static final String PAGE = """
            {"asOf":"2026-12-20T10:35:03Z","page":1,"pageSize":1,"total":3,"quantity":7,"confirmedQuantity":7,
             "paidAmount":2345.75,"byStatus":[{"status":"CONFIRMED","bookings":3,"quantity":7}],
             "rows":[{"bookingId":145,"eventId":8,"eventName":"Gala","bookingStatus":"CONFIRMED",
             "paymentStatus":"SUCCEEDED","quantity":2,"totalAmount":1345.25,"paymentAmount":1345.25,"attempt":2,
             "createdAt":"2026-12-20T10:30:03Z","confirmedAt":"2026-12-20T10:32:55Z","issued":1,"issue":"One ticket missing"}]}
            """;
    @Autowired MockRestServiceServer backend;
    @Autowired MockMvc mvc;

    @BeforeEach void reset() { backend.reset(); }
    @AfterEach void verify() { backend.verify(); }

    private void events() {
        backend.expect(requestTo(API + "/events"))
                .andRespond(withSuccess("[{\"id\":8,\"name\":\"Gala\"}]", MediaType.APPLICATION_JSON));
    }

    @Test void authenticationRequired() throws Exception {
        mvc.perform(get("/bookings")).andExpect(status().is3xxRedirection());
        mvc.perform(get("/bookings/activity")).andExpect(status().is3xxRedirection());
    }

    @Test @WithMockUser void filtersPaginationTotalsPaymentsAndIssues() throws Exception {
        events();
        backend.expect(requestTo(REPORT+"eventId=8&bookingStatus=CONFIRMED&paymentStatus=SUCCEEDED&page=1"))
                .andExpect(header("X-Admin-Key","fixture-key"))
                .andRespond(withSuccess(PAGE,MediaType.APPLICATION_JSON));
        mvc.perform(get("/bookings?eventId=8&bookingStatus=CONFIRMED&paymentStatus=SUCCEEDED&page=1"))
                .andExpect(status().isOk()).andExpect(view().name("booking-report"))
                .andExpect(content().string(containsString("2,345.75")))
                .andExpect(content().string(containsString("1,345.25 · Attempt 2")))
                .andExpect(content().string(containsString("20 Dec 2026 · 10:32")))
                .andExpect(content().string(containsString("One ticket missing")))
                .andExpect(content().string(containsString("Page 2 of 3")))
                .andExpect(content().string(containsString("paymentStatus=SUCCEEDED&amp;page=2")))
                .andExpect(content().string(containsString("/bookings/activity?bookingId=145")))
                .andExpect(content().string(not(containsString("fixture-key"))));
    }

    @Test @WithMockUser void noAttemptIsDistinctFromFailure() throws Exception {
        events();
        String unpaid = PAGE.replace("SUCCEEDED","NOT_STARTED").replace("CONFIRMED","EXPIRED")
                .replace("\"paymentAmount\":1345.25,\"attempt\":2","\"paymentAmount\":null,\"attempt\":null")
                .replace("\"confirmedAt\"","\"expiresAt\"");
        backend.expect(requestTo(REPORT+"bookingId=145&page=0"))
                .andRespond(withSuccess(unpaid,MediaType.APPLICATION_JSON));
        mvc.perform(get("/bookings?bookingId=145")).andExpect(view().name("booking-report"))
                .andExpect(content().string(containsString("data-state=\"NOT_STARTED\">Not attempted")))
                .andExpect(content().string(containsString("Expired 20 Dec 2026")))
                .andExpect(content().string(not(containsString("Attempt 2"))));
    }

    @Test @WithMockUser void emptyPageIsNotAnOutage() throws Exception {
        events();
        backend.expect(requestTo(REPORT+"page=0")).andRespond(withSuccess("""
                {"asOf":"2026-12-20T10:35:03Z","page":0,"pageSize":25,"total":0,"quantity":0,"confirmedQuantity":0,
                "paidAmount":0,"byStatus":[],"rows":[]}
                """,MediaType.APPLICATION_JSON));
        mvc.perform(get("/bookings")).andExpect(view().name("booking-report"))
                .andExpect(content().string(containsString("No bookings yet")))
                .andExpect(content().string(not(containsString("report unavailable"))));
    }

    @Test @WithMockUser void backendErrorsDoNotShowZeroSales() throws Exception {
        events();
        backend.expect(requestTo(REPORT+"page=0")).andRespond(withServerError());
        mvc.perform(get("/bookings")).andExpect(view().name("booking-report"))
                .andExpect(content().string(containsString("Booking report unavailable")))
                .andExpect(content().string(not(containsString("No bookings yet"))));
    }

    @Test @WithMockUser void activityStaysOnActivityAndLinksToReport() throws Exception {
        events();
        backend.expect(requestTo(API+"/admin/booking-activity")).andExpect(header("X-Admin-Key","fixture-key"))
                .andRespond(withSuccess("""
                    [{"at":"2026-12-20T10:35:03Z","operation":"PAY","outcome":"SUCCESS","bookingId":145,"eventId":8}]
                    """,MediaType.APPLICATION_JSON));
        mvc.perform(get("/bookings/activity?bookingId=145")).andExpect(view().name("bookings"))
                .andExpect(content().string(containsString("action=\"/bookings/activity\"")))
                .andExpect(content().string(containsString("href=\"/bookings?bookingId=145\"")))
                .andExpect(content().string(containsString("href=\"/bookings/activity?bookingId=145\"")));
    }
}
