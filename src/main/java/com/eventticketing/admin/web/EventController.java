package com.eventticketing.admin.web;

import com.eventticketing.admin.client.HallClient;
import com.eventticketing.admin.client.OrganizerClient;
import com.eventticketing.admin.client.TicketingApiException;
import com.eventticketing.admin.client.EventClient;
import com.eventticketing.admin.client.dto.EventResponse;
import com.eventticketing.admin.client.dto.UpdateEventStatusRequest;
import com.eventticketing.admin.web.form.EventForm;
import jakarta.validation.Valid;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.validation.BindingResult;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

import java.time.Instant;
import java.util.List;
import java.util.Set;

@Controller
@RequestMapping("/events")
public class EventController {

    private static final List<String> STATUSES = List.of("DRAFT", "PUBLISHED", "CANCELLED", "SOLD_OUT");

    private final EventClient client;

    private final HallClient hallClient;
    private final OrganizerClient organizerClient;

    public EventController(EventClient client, HallClient hallClient, OrganizerClient organizerClient) {
        this.client = client;
        this.hallClient = hallClient;
        this.organizerClient = organizerClient;
    }

    @GetMapping
    public String list(Model model) {
        model.addAttribute("events", client.listEvents());
        model.addAttribute("now", Instant.now());
        model.addAttribute("layoutsEnabled", true);
        return "events/list";
    }

    @GetMapping("/new")
    public String createForm(Model model) {
        model.addAttribute("event", new EventForm());
        addFormOptions(model);
        return "events/form";
    }

    @PostMapping
    public String create(@Valid @ModelAttribute("event") EventForm form, BindingResult binding,
                         Model model, RedirectAttributes ra) {
        if (binding.hasErrors()) {
            addFormOptions(model);
            return "events/form";
        }
        try {
            EventResponse created = client.createEvent(EventFormMapper.toCreateRequest(form));
            ra.addFlashAttribute("success", "Event created. Set pricing, then publish it.");
            return "redirect:/events/" + created.id();
        } catch (TicketingApiException ex) {
            addFormOptions(model);
            model.addAttribute("error", ex.getMessage());
            return "events/form";
        }
    }

    @GetMapping("/{id}")
    public String view(@PathVariable Long id, Model model) {
        var event = client.getEvent(id);
        model.addAttribute("event", event);
        model.addAttribute("prices", event.pricing() == null ? List.of()
                : event.pricing().stream().sorted(PricingOrder.PRICES).toList());
        model.addAttribute("now", Instant.now());
        model.addAttribute("layoutsEnabled", true);
        model.addAttribute("statuses", STATUSES);
        return "events/view";
    }

    @GetMapping("/{id}/edit")
    public String editForm(@PathVariable Long id, Model model) {
        EventResponse event = client.getEvent(id);
        EventForm form = EventFormMapper.toForm(event);
        setLayoutContext(model, event);
        model.addAttribute("event", form);
        model.addAttribute("id", id);
        addFormOptions(model);
        return "events/form";
    }

    @PostMapping("/{id}")
    public String update(@PathVariable Long id, @Valid @ModelAttribute("event") EventForm form,
                         BindingResult binding, @RequestParam(required = false) String layoutConfirmation,
                         Model model, RedirectAttributes ra) {
        EventResponse saved = client.getEvent(id);
        boolean switching = LayoutSwitchReview.switching(saved, form);
        if (binding.hasErrors() || (switching && (LayoutSwitchReview.layoutBlock(saved) != null
                || !LayoutSwitchReview.confirmationKey(saved, form).equals(layoutConfirmation)))) {
            model.addAttribute("id", id);
            setLayoutContext(model, saved);
            if (!binding.hasErrors()) {
                model.addAttribute("error", LayoutSwitchReview.layoutBlock(saved) != null ? LayoutSwitchReview.layoutBlock(saved) :
                        "Review the current layout and prices, then confirm the switch before saving.");
            }
            addFormOptions(model);
            return "events/form";
        }
        try {
            client.updateEvent(id, EventFormMapper.toCreateRequest(form));
        } catch (TicketingApiException ex) {
            model.addAttribute("id", id);
            setLayoutContext(model, client.getEvent(id));
            addFormOptions(model);
            model.addAttribute("error", ex.getMessage());
            return "events/form";
        }
        ra.addFlashAttribute("success", switching
                ? "Layout changed. Set section prices and review table sales before publishing."
                : "Event updated.");
        return "redirect:/events/" + id;
    }

    @PostMapping("/{id}/status")
    public String changeStatus(@PathVariable Long id, @RequestParam String status, RedirectAttributes ra) {
        try {
            client.updateStatus(id, new UpdateEventStatusRequest(status));
            ra.addFlashAttribute("success", "Status changed to " + status + ".");
        } catch (TicketingApiException ex) {
            ra.addFlashAttribute("error", ex.getMessage());
        }
        return "redirect:/events/" + id;
    }

    @PostMapping("/{id}/delete")
    public String delete(@PathVariable Long id, RedirectAttributes ra) {
        try {
            client.deleteEvent(id);
            ra.addFlashAttribute("success", "Event deleted.");
        } catch (TicketingApiException ex) {
            ra.addFlashAttribute("error", ex.getMessage());
        }
        return "redirect:/events";
    }

    // ---------------------------------------------------------------- helpers

    private void addFormOptions(Model model) {
        model.addAttribute("organizers", organizerClient.listOrganizers());
        model.addAttribute("halls", hallClient.listHalls());
        model.addAttribute("layoutsEnabled", true);
    }

    private void setLayoutContext(Model model, EventResponse event) {
        model.addAttribute("savedHallId", event.hall() != null ? event.hall().id() : null);
        model.addAttribute("savedHallName", event.hall() != null ? event.hall().name() : null);
        model.addAttribute("savedLayoutId", event.effectiveLayoutId());
        model.addAttribute("savedLayoutName", event.layoutName());
        model.addAttribute("layoutLocked", LayoutSwitchReview.layoutBlock(event) != null);
        model.addAttribute("layoutBlock", LayoutSwitchReview.layoutBlock(event));
        model.addAttribute("priceCount", LayoutSwitchReview.priceCount(event));
        model.addAttribute("overrideCount", LayoutSwitchReview.overrideCount(event));
        model.addAttribute("importedTickets", event.layoutEdit() != null && event.layoutEdit().importedTickets());
    }

}
