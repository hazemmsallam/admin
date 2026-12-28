package com.eventticketing.admin.web;

import com.eventticketing.admin.client.SeatAvailabilityClient;
import com.eventticketing.admin.client.TicketingApiException;
import org.springframework.web.client.RestClientException;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;
import java.util.List;

@Controller
@RequestMapping("/events/{id}/seat-blocks")
public class SeatBlockController {
    private final SeatAvailabilityClient availability;

    public SeatBlockController(SeatAvailabilityClient availability) {
        this.availability = availability;
    }

    @GetMapping
    public String page(@PathVariable Long id) {
        return "redirect:/bookings/live?eventId=" + id + "&mode=manage";
    }

    @PostMapping
    public String update(@PathVariable Long id,@RequestParam List<Long> seatIds,@RequestParam boolean blocked,
                         RedirectAttributes flash) {
        try {
            int count = availability.update(id, seatIds, blocked);
            flash.addFlashAttribute("success",(blocked?"Seats closed · تم إغلاق المقاعد ":"Seats reopened · تم فتح المقاعد ")+count);
        } catch (TicketingApiException | RestClientException ex) {
            flash.addFlashAttribute("error","Refresh and verify availability · تعذّر التعديل، راجع توافر المقاعد");
        }
        return page(id);
    }
}