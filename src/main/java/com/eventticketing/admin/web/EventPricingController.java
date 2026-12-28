package com.eventticketing.admin.web;

import com.eventticketing.admin.client.HallClient;
import com.eventticketing.admin.client.TicketingApiException;
import com.eventticketing.admin.client.EventClient;
import com.eventticketing.admin.client.dto.EventResponse;
import com.eventticketing.admin.client.dto.HallResponse;
import com.eventticketing.admin.client.dto.PricingItem;
import com.eventticketing.admin.client.dto.PricingResponse;
import com.eventticketing.admin.client.dto.SectionResponse;
import com.eventticketing.admin.client.dto.SetEventPricingRequest;
import com.eventticketing.admin.web.form.PricingForm;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

@Controller
@RequestMapping("/events")
public class EventPricingController {
    private final EventClient client;
    private final HallClient hallClient;

    public EventPricingController(EventClient client, HallClient hallClient) {
        this.client = client;
        this.hallClient = hallClient;
    }

    @GetMapping("/{id}/pricing")
    public String pricingForm(@PathVariable Long id, Model model) {
        EventResponse event = client.getEvent(id);
        HallResponse hall = hallClient.getHall(event.effectiveLayoutId());
        model.addAttribute("layoutsEnabled", true);
        model.addAttribute("event", event);
        model.addAttribute("hall", hall);
        model.addAttribute("pricing", toPricingForm(event, hall));
        return "events/pricing";
    }

    @PostMapping("/{id}/pricing")
    public String setPricing(@PathVariable Long id, @ModelAttribute("pricing") PricingForm form,
                             Model model, RedirectAttributes ra) {
        EventResponse event = client.getEvent(id);
        HallResponse hall = hallClient.getHall(event.effectiveLayoutId());
        model.addAttribute("layoutsEnabled", true);
        List<PricingItem> items = new ArrayList<>();

        if (hall.sections() != null) {
            // Dynamic per-section pricing — any section name, any price.
            for (PricingForm.SectionPriceRow row : form.getSections()) {
                if (row != null && row.getSectionId() != null && row.getPrice() != null) {
                    items.add(new PricingItem(row.getSectionId(), row.getPrice()));
                }
            }
        }
        try {
            client.setPricing(id, new SetEventPricingRequest(items));
            ra.addFlashAttribute("success", "Pricing saved.");
            return "redirect:/events/" + id;
        } catch (TicketingApiException ex) {
            model.addAttribute("event", event);
            model.addAttribute("hall", hall);
            model.addAttribute("error", ex.getMessage());
            return "events/pricing";
        }
    }

    private PricingForm toPricingForm(EventResponse event, HallResponse hall) {
        PricingForm form = new PricingForm();

        // Existing per-section prices already configured for this event, keyed by section id.
        java.util.Map<Long, BigDecimal> pricedBySection = new java.util.HashMap<>();
        if (event.pricing() != null) {
            for (PricingResponse p : event.pricing()) {
                pricedBySection.put(p.sectionId(), p.price());
            }
        }

        if (hall.sections() != null) {
            for (SectionResponse section : hall.sections()) {
                if ("EMPTY".equals(section.bookingMode())) continue;
                PricingForm.SectionPriceRow row = new PricingForm.SectionPriceRow();
                row.setSectionId(section.id());
                row.setName(section.name());
                row.setBookingMode(section.bookingMode());
                // Prefill with this event's configured price; blank until the admin sets one,
                // because a section has no price of its own.
                row.setPrice(pricedBySection.get(section.id()));
                form.getSections().add(row);
            }
        }
        return form;
    }
}
