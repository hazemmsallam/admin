package com.eventticketing.admin.web;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.security.test.context.support.WithAnonymousUser;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.test.web.client.match.MockRestRequestMatchers;
import org.springframework.test.web.servlet.MockMvc;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = "BOOKING_ADMIN_KEY=fixture-key")
@Import(HallLayoutsTest.Fixture.class)
@AutoConfigureMockMvc
@WithMockUser
class AppearanceControllerTest {
    private static final String HOST = "https://layouts.invalid";
    private static final String PROFILE = """
            {"finish":"NIGHT","trim":"SILVER","lighting":"CONCERT","intensity":120,
             "upholstery":"NAVY","stage":"MIDNIGHT"}
            """;
    private static final String DATA = """
            {"layoutId":9,"name":"Recital","settings":null,"inherited":%s}
            """.formatted(PROFILE);
    private static final String HALL = """
            {"id":9,"hallId":8,"layoutName":"Dinner","name":"Palace","seated":true,
             "seats":[{"id":77,"label":"</script><script>foo()"}],"sections":[{"id":17,"name":"Hall"}]}
            """;
    @Autowired MockRestServiceServer backend;
    @Autowired MockMvc mvc;
    @BeforeEach void reset() { backend.reset(); }
    @AfterEach void verify() { backend.verify(); }

    @Test void eventUsesItsExactLayoutAndSafePreviewData() throws Exception {
        backend.expect(requestTo(HOST + "/api/events/20/appearance"))
                .andExpect(MockRestRequestMatchers.header("X-Admin-Key","fixture-key"))
                .andRespond(withSuccess(DATA, MediaType.APPLICATION_JSON));
        backend.expect(requestTo(HOST + "/api/halls/9")).andRespond(withSuccess(HALL, MediaType.APPLICATION_JSON));
        mvc.perform(get("/events/20/appearance")).andExpect(status().isOk()).andExpect(view().name("appearance"))
                .andExpect(content().string(containsString("href=\"/halls/9/appearance\"")))
                .andExpect(content().string(containsString("data-event=\"true\"")))
                .andExpect(content().string(containsString("1 seat · 1 section")))
                .andExpect(content().string(containsString("\"intensity\":120")))
                .andExpect(content().string(containsString("\"id\":77")))
                .andExpect(content().string(not(containsString("fixture-key"))))
                .andExpect(content().string(not(containsString("</script><script>foo()"))));
    }

    @Test void layoutLinksBackToTheSameDrawing() throws Exception {
        backend.expect(requestTo(HOST + "/api/halls/9/appearance")).andRespond(withSuccess(DATA, MediaType.APPLICATION_JSON));
        backend.expect(requestTo(HOST + "/api/halls/9")).andRespond(withSuccess(HALL, MediaType.APPLICATION_JSON));
        mvc.perform(get("/halls/9/appearance")).andExpect(view().name("appearance"))
                .andExpect(content().string(containsString("href=\"/halls/9\"")))
                .andExpect(content().string(containsString("data-event=\"false\"")));
    }

    @Test void savesOnlyTheProfileAndRemovesOnlyTheEventOverride() throws Exception {
        backend.expect(requestTo(HOST + "/api/halls/9/appearance")).andExpect(method(HttpMethod.PUT))
                .andExpect(MockRestRequestMatchers.header("X-Admin-Key","fixture-key"))
                .andExpect(MockRestRequestMatchers.content().json(PROFILE, true))
                .andRespond(withSuccess(DATA, MediaType.APPLICATION_JSON));
        backend.expect(requestTo(HOST + "/api/events/20/appearance")).andExpect(method(HttpMethod.DELETE))
                .andExpect(MockRestRequestMatchers.header("X-Admin-Key","fixture-key"))
                .andRespond(withSuccess(DATA, MediaType.APPLICATION_JSON));
        mvc.perform(put("/halls/9/appearance").with(csrf()).contentType(MediaType.APPLICATION_JSON).content(PROFILE))
                .andExpect(status().isOk()).andExpect(jsonPath("$.layoutId").value(9));
        mvc.perform(delete("/events/20/appearance").with(csrf())).andExpect(status().isOk())
                .andExpect(jsonPath("$.inherited.stage").value("MIDNIGHT"));
    }

    @Test void viewerAllowsOnlyRendererAssetsAndWritesNeedCsrf() throws Exception {
        var js = MediaType.parseMediaType("application/javascript");
        backend.expect(requestTo(HOST + "/viewer/v1/studio-camera.js")).andRespond(withSuccess("export {}", js));
        backend.expect(requestTo(HOST + "/viewer/v1/seat-input.js")).andRespond(withSuccess("<html>", MediaType.TEXT_HTML));
        mvc.perform(get("/viewer/v1/studio-camera.js?url=anything")).andExpect(status().isOk())
                .andExpect(content().contentType(js)).andExpect(content().string("export {}"));
        mvc.perform(get("/viewer/v1/seat-input.js")).andExpect(status().isBadGateway());
        mvc.perform(get("/viewer/v1/bridge.js")).andExpect(status().isNotFound());
        mvc.perform(delete("/events/20/appearance")).andExpect(status().isForbidden());
    }

    @Test @WithAnonymousUser void viewerAndPagesRequireSignIn() throws Exception {
        mvc.perform(get("/viewer/v1/studio-camera.js")).andExpect(status().is3xxRedirection());
        mvc.perform(get("/halls/9/appearance")).andExpect(status().is3xxRedirection());
    }
}
