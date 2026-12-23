package com.eventticketing.admin.web;

import com.eventticketing.admin.client.TicketingClient;
import com.eventticketing.admin.client.dto.EventSummaryResponse;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;

import java.time.Instant;
import java.util.Comparator;

@Controller
public class DashboardController {

    private final TicketingClient client;

    public DashboardController(TicketingClient client) {
        this.client = client;
    }

    @GetMapping("/")
    public String dashboard(Model model) {
        var halls = client.listHalls();
        var events = client.listEvents();
        var now = Instant.now();
        // Choose upcoming dates first. Keep past events accessible, newest first.
        var lineup = events.stream().sorted(Comparator.comparing(
                EventSummaryResponse::startAt, Comparator.nullsLast((a,b) -> {
                    boolean past = a.isBefore(now);
                    if (past != b.isBefore(now)) return past ? 1 : -1;
                    return past ? b.compareTo(a) : a.compareTo(b);
                }))).toList();
        var promoted = lineup.stream()
                .filter(e -> "PUBLISHED".equals(e.status()) || "SOLD_OUT".equals(e.status()))
                .sorted(Comparator.comparing(e -> !Boolean.TRUE.equals(e.featured())))
                .limit(6).toList();
        model.addAttribute("organizerCount", client.listOrganizers().size());
        model.addAttribute("hallCount", halls.size());
        model.addAttribute("eventCount", events.size());
        model.addAttribute("lineup", lineup.stream().limit(5).toList());
        model.addAttribute("spotlight", promoted.isEmpty() ? lineup.stream().limit(1).toList() : promoted);
        model.addAttribute("halls", halls.stream().limit(4).toList());
        model.addAttribute("layoutsEnabled", true);
        return "dashboard";
    }
}
