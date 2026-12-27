package com.eventticketing.admin.web;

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
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.client.RestClient;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import org.springframework.test.web.client.match.MockRestRequestMatchers;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = "BOOKING_ADMIN_KEY=fixture-key")
@AutoConfigureMockMvc
class TicketInventoryControllerTest {
    private static final String PATH = "/events/2/ticket-inventory";
    private static final String API = "https://inventory.invalid/api/admin" + PATH;
    private static final String STOCK = """
            {"external":false,"total":2,"assigned":0,"issued":0,"missingLabels":["A-1","B-2"]}
            """;
    private static final String CHECK = """
            {"inventory":%s,"matched":1,"missingLabels":["B-2"],"previewToken":"receipt-from-api",
             "rows":[{"rowNumber":2,"seatLabel":"A-1","ticketNumber":"00005","sectionName":"VIP","sectionId":4}]}
            """.formatted(STOCK);
    private final MockHttpSession session = new MockHttpSession();
    private final MockMultipartFile file = new MockMultipartFile("file", "codes.xlsx", null, "fixture".getBytes());

    @TestConfiguration
    static class Fixture {
        @Bean RestClient.Builder fixtureBuilder() { return RestClient.builder().baseUrl("https://inventory.invalid"); }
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

    @Test void loginRequired() throws Exception {
        mvc.perform(get(PATH)).andExpect(status().is3xxRedirection());
        mvc.perform(get(PATH + "/template")).andExpect(status().is3xxRedirection());
        mvc.perform(get("/events/2/tables")).andExpect(status().is3xxRedirection());
    }

    private static final String TABLE_ROUTE = "/events/2/tables";
    private static final String TABLE_API = "https://inventory.invalid/api/admin" + TABLE_ROUTE;
    private static final String TABLE_DATA = """
            [{"tableId":7,"sectionId":4,"sectionName":"VIP","label":"T1","guestCapacity":5,
              "seatIds":[],"sellingMode":"WHOLE_TABLE","ticketMode":"PER_TABLE","price":30,"overridden":false},
             {"tableId":9,"sectionId":4,"sectionName":"VIP","label":"T2","guestCapacity":2,
              "seatIds":[17,18],"sellingMode":"WHOLE_TABLE","ticketMode":"PER_SEAT",
              "price":120,"priceOverride":120,"overridden":true}]
            """;

    @Test @WithMockUser void draftTableSettingsShowInheritedAndCustomPrices() throws Exception {
        backend.expect(requestTo("https://inventory.invalid/api/events/2")).andRespond(withSuccess("""
                {"id":2,"name":"Gala","status":"DRAFT","pricing":[{"sectionId":4,"price":30}]}
                """, MediaType.APPLICATION_JSON));
        backend.expect(requestTo(TABLE_API)).andExpect(MockRestRequestMatchers.header("X-Admin-Key","fixture-key"))
                .andRespond(withSuccess(TABLE_DATA, MediaType.APPLICATION_JSON));
        backend.expect(requestTo(API)).andRespond(withSuccess(STOCK, MediaType.APPLICATION_JSON));
        mvc.perform(get(TABLE_ROUTE)).andExpect(status().isOk())
                .andExpect(content().string(containsString("Section price · 30")))
                .andExpect(content().string(containsString("No chairs")))
                .andExpect(content().string(containsString("value=\"120\"")))
                .andExpect(content().string(containsString("Save table settings")))
                .andExpect(content().string(not(containsString("fixture-key"))));
    }

    @Test @WithMockUser void existingInventoryLocksTableEditor() throws Exception {
        backend.expect(requestTo("https://inventory.invalid/api/events/2")).andRespond(withSuccess("""
                {"id":2,"name":"Gala","status":"DRAFT"}
                """, MediaType.APPLICATION_JSON));
        backend.expect(requestTo(TABLE_API)).andRespond(withSuccess(TABLE_DATA, MediaType.APPLICATION_JSON));
        backend.expect(requestTo(API)).andRespond(withSuccess(STOCK.replace("false","true"), MediaType.APPLICATION_JSON));
        mvc.perform(get(TABLE_ROUTE)).andExpect(status().isOk())
                .andExpect(content().string(not(containsString("Save table settings"))));
    }

    @Test @WithMockUser void tableSettingsUseCsrfAndForwardOnlyOverrides() throws Exception {
        String update = """
                {"tables":[{"tableId":9,"sellingMode":"WHOLE_TABLE","ticketMode":"PER_SEAT","price":null}]}
                """;
        mvc.perform(put(TABLE_ROUTE).contentType(MediaType.APPLICATION_JSON).content(update)).andExpect(status().isForbidden());
        backend.expect(requestTo(TABLE_API)).andExpect(MockRestRequestMatchers.header("X-Admin-Key","fixture-key"))
                .andExpect(MockRestRequestMatchers.method(org.springframework.http.HttpMethod.PUT))
                .andExpect(MockRestRequestMatchers.content().json(update))
                .andRespond(withSuccess(TABLE_DATA, MediaType.APPLICATION_JSON));
        mvc.perform(put(TABLE_ROUTE).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(update))
                .andExpect(status().isOk()).andExpect(jsonPath("$[1].priceOverride").value(120));
    }

    @Test @WithMockUser void screenShowsEventAndUnassignedSeats() throws Exception {
        backend.expect(requestTo("https://inventory.invalid/api/events/2"))
                .andRespond(withSuccess("{\"id\":2,\"name\":\"Gala\"}", MediaType.APPLICATION_JSON));
        backend.expect(requestTo(API)).andExpect(MockRestRequestMatchers.header("X-Admin-Key","fixture-key"))
                .andRespond(withSuccess(STOCK, MediaType.APPLICATION_JSON));
        mvc.perform(get(PATH)).andExpect(status().isOk()).andExpect(content().string(containsString("Gala")))
                .andExpect(content().string(containsString("A-1 · B-2")))
                .andExpect(content().string(not(containsString("fixture-key"))));
    }

    @Test @WithMockUser void templateUsesServerCredentials() throws Exception {
        backend.expect(requestTo(API+"/template")).andExpect(MockRestRequestMatchers.header("X-Admin-Key","fixture-key"))
                .andRespond(withSuccess("template", MediaType.APPLICATION_OCTET_STREAM));
        mvc.perform(get(PATH+"/template")).andExpect(status().isOk())
                .andExpect(header().string("Content-Disposition",containsString("event-2-tickets.xlsx")))
                .andExpect(content().string("template"));
    }

    @Test @WithMockUser void previewIsCsrfProtectedAndRejectsOtherFiles() throws Exception {
        mvc.perform(multipart(PATH+"/preview").file(file)).andExpect(status().isForbidden());
        mvc.perform(multipart(PATH+"/preview").file(new MockMultipartFile("file","sheet.xls",null,new byte[]{1}))
                .with(csrf())).andExpect(status().isBadRequest());
    }

    @Test @WithMockUser void invalidPreviewDoesNotAuthorizeImport() throws Exception {
        backend.expect(requestTo(API+"/preview")).andRespond(withSuccess(
                CHECK.replace("\"sectionId\":4", "\"error\":\"Unknown seat\""), MediaType.APPLICATION_JSON));
        mvc.perform(multipart(PATH+"/preview").file(file).with(csrf()).session(session))
                .andExpect(status().isOk()).andExpect(jsonPath("$.receipt").doesNotExist())
                .andExpect(jsonPath("$.rows[0].error").value("Unknown seat"));
    }

    @Test @WithMockUser void confirmIsBoundToSessionEventVerifiedBytesAndSingleUse() throws Exception {
        backend.expect(requestTo(API+"/preview")).andExpect(MockRestRequestMatchers.header("X-Admin-Key","fixture-key"))
                .andExpect(MockRestRequestMatchers.content().string(containsString("fixture")))
                .andRespond(withSuccess(CHECK,MediaType.APPLICATION_JSON));
        backend.expect(requestTo(API+"/confirm")).andExpect(MockRestRequestMatchers.header("X-Admin-Key","fixture-key"))
                .andExpect(MockRestRequestMatchers.content().string(containsString("receipt-from-api")))
                .andExpect(MockRestRequestMatchers.content().string(containsString("verified")))
                .andExpect(MockRestRequestMatchers.content().string(containsString("fixture")))
                .andRespond(withSuccess(STOCK.replace("false","true"),MediaType.APPLICATION_JSON));
        var result=mvc.perform(multipart(PATH+"/preview").file(file).session(session).with(csrf()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.previewToken").doesNotExist())
                .andExpect(jsonPath("$.rows[0].ticketNumber").value("00005"))
                .andReturn().getResponse().getContentAsString();
        String receipt=json.readTree(result).get("receipt").asText();
        assertFalse(receipt.isBlank());
        confirm(PATH,file,new MockHttpSession(),receipt,"true",409);
        confirm(PATH.replace("/2/","/3/"),file,session,receipt,"true",409);
        confirm(PATH,file,session,receipt,"false",409);
        confirm(PATH,new MockMultipartFile("file","codes.xlsx",null,"changed".getBytes()),session,receipt,"true",409);
        confirm(PATH,file,session,receipt,"true",200);
        confirm(PATH,file,session,receipt,"true",409);
    }

    private void confirm(String path, MockMultipartFile data, MockHttpSession owner,
                         String receipt, String verified, int expected) throws Exception {
        mvc.perform(multipart(path+"/confirm").file(data).session(owner).with(csrf())
                .param("receipt",receipt).param("verified",verified)).andExpect(status().is(expected));
    }
}
