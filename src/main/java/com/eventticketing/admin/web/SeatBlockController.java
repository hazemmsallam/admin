package com.eventticketing.admin.web;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.client.RestClient;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;
import java.util.*;

@Controller
@RequestMapping("/events/{id}/seat-blocks")
public class SeatBlockController {
    private final RestClient rest;
    private final String key;
    private static final String PATH = "/api/admin/events/{id}/seat-blocks";

    public SeatBlockController(RestClient rest, @Value("${BOOKING_ADMIN_KEY:}") String key) {
        this.rest=rest;
        this.key=key;
    }

    @GetMapping
    public String page(@PathVariable Long id, Model model) {
        model.addAttribute("plan",rest.get().uri(PATH,id).header("X-Admin-Key",key).retrieve().body(Map.class));
        model.addAttribute("eventId",id);
        return "events/seat-blocks";
    }

    @PostMapping
    public String update(@PathVariable Long id,@RequestParam List<Long> seatIds,@RequestParam boolean blocked,
                         RedirectAttributes flash) {
        try {
            var count=rest.put().uri(PATH,id).header("X-Admin-Key",key)
                    .body(Map.of("seatIds",seatIds,"blocked",blocked)).retrieve().body(Integer.class);
            flash.addFlashAttribute("success",(blocked?"Seats closed · تم إغلاق المقاعد ":"Seats reopened · تم فتح المقاعد ")+count);
        } catch(org.springframework.web.client.RestClientResponseException ex) {
            flash.addFlashAttribute("error","Refresh and verify availability · تعذّر التعديل، راجع توافر المقاعد");
        }
        return "redirect:/events/"+id+"/seat-blocks";
    }
}