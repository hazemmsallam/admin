package com.eventticketing.admin.web;

import com.eventticketing.admin.client.*;
import com.eventticketing.admin.client.TicketInventoryClient.Inventory;
import com.eventticketing.admin.client.TicketInventoryClient.Preview;
import com.eventticketing.admin.config.TicketingClientConfig;
import com.eventticketing.admin.config.TicketingProperties;
import com.eventticketing.admin.service.ImportPreviewService;
import com.eventticketing.admin.service.InitialSeatLayoutService;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.client.RestClient;

import static org.junit.jupiter.api.Assertions.*;
import org.springframework.test.web.client.match.MockRestRequestMatchers;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.headerDoesNotExist;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class AdminContractsTest {
    private static final String API = "https://fixture.invalid";
    private static final String SAVE = "/halls/12/seats";
    private static final String BLOCK = "/events/42/seat-blocks";
    private final ObjectMapper json = new ObjectMapper();
    // Keep the production status handler, unlike an unconfigured RestClient test double.
    private final RestClient.Builder builder = new TicketingClientConfig()
            .ticketingRestClient(new TicketingProperties(API), json).mutate();
    private final MockRestServiceServer backend = MockRestServiceServer.bindTo(builder).build();
    private final RestClient rest = builder.build();
    private final HallClient halls = new HallClient(rest);
    private final MockMvc mvc = MockMvcBuilders.standaloneSetup(
            new HallController(halls, json, new InitialSeatLayoutService(halls, json)),
            new SeatBlockController(new SeatAvailabilityClient(rest, new AdminAccess("fixture")))).build();

    @AfterEach void verifyBackend() {
        backend.verify();
    }

    @Test void preservesConfirmationCodeAcrossTheProxyWithoutDecoratingTheText() throws Exception {
        backend.expect(requestTo(API + "/api" + SAVE)).andExpect(headerDoesNotExist("X-Admin-Key"))
                .andRespond(withBadRequest().contentType(MediaType.APPLICATION_JSON)
                        .body("""
                            {"code":"TABLE_CHANGE_CONFIRMATION_REQUIRED","message":"راجع التغيير"}
                            """));
        mvc.perform(post(SAVE).contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest())
                .andExpect(header().string("X-Ticketing-Error-Code", "TABLE_CHANGE_CONFIRMATION_REQUIRED"))
                .andExpect(content().string("راجع التغيير"));
    }

    @Test void preservesUntaggedConflictStatus() throws Exception {
        backend.expect(requestTo(API + "/api" + SAVE))
                .andRespond(withStatus(HttpStatus.CONFLICT).body("""
                        {"message":"Seats are booked"}
                        """));
        mvc.perform(post(SAVE).contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isConflict()).andExpect(content().string("Seats are booked"))
                .andExpect(header().doesNotExist("X-Ticketing-Error-Code"));
    }

    @Test void backendFailureIsNotConvertedToValidation() throws Exception {
        backend.expect(requestTo(API + "/api" + SAVE)).andRespond(withServerError().body("""
                {"message":"upstream internals"}
                """));
        mvc.perform(post(SAVE).contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isInternalServerError()).andExpect(content().string("Layout service unavailable."));
    }

    @Test void failedSeatCloseReturnsToTheActiveMapForBothFailureKinds() throws Exception {
        backend.expect(requestTo(API + "/api/admin" + BLOCK)).andExpect(MockRestRequestMatchers.header("X-Admin-Key", "fixture"))
                .andRespond(withStatus(HttpStatus.CONFLICT));
        backend.expect(requestTo(API + "/api/admin" + BLOCK)).andRespond(withException(new IOException("offline")));
        for (int i = 0; i < 2; i++) {
            mvc.perform(post(BLOCK).param("seatIds", "7").param("blocked", "true"))
                    .andExpect(redirectedUrl("/bookings/live?eventId=42&mode=manage"))
                    .andExpect(flash().attributeExists("error"));
        }
    }

    private static ImportPreviewService service(long epochSeconds) {
        return new ImportPreviewService(Clock.fixed(Instant.ofEpochSecond(epochSeconds), ZoneOffset.UTC));
    }

    private static Preview validPreview() {
        return new Preview(new Inventory(false, 1, 0, 0, null, List.of()),
                List.of(new TicketInventoryClient.Row(2, "A1", "123", "A", 9L, null)), 1, List.of(), "token");
    }

    @Test void workbookReceiptExpiresAtExactlyTenMinutes() {
        byte[] workbook = {7};
        var pending = service(0).issue(12, workbook, validPreview());
        String id = pending.receipt().toString();
        assertEquals("token", service(599).verify(pending, 12, workbook, id, true));
        assertEquals(409, assertThrows(TicketingApiException.class,
                () -> service(600).verify(pending, 12, workbook, id, true)).getStatus());
    }

    @Test void onlyOneConcurrentApprovalCanConsumeTheReceipt() throws Exception {
        var session = new MockHttpSession();
        var approvals = service(0);
        var receipts = new SessionImportReceipts(approvals);
        byte[] workbook = {7};
        var pending = approvals.issue(12, workbook, validPreview());
        receipts.replace(session, pending);
        var ready = new CountDownLatch(2);
        try (var executor = Executors.newFixedThreadPool(2)) {
            java.util.concurrent.Callable<Integer> consume = () -> {
                ready.countDown();
                ready.await();
                try {
                    assertEquals("token", receipts.consume(session, 12, workbook, pending.receipt().toString(), true));
                    return 1;
                } catch (TicketingApiException ex) {
                    assertEquals(409, ex.getStatus());
                    return 0;
                }
            };
            var one = executor.submit(consume);
            var two = executor.submit(consume);
            assertEquals(1, one.get() + two.get());
        }
    }
}
