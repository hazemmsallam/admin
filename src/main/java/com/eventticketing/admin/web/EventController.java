package com.eventticketing.admin.web;

import com.eventticketing.admin.client.TicketingApiException;
import com.eventticketing.admin.client.TicketingClient;
import com.eventticketing.admin.client.dto.CreateEventRequest;
import com.eventticketing.admin.client.dto.EventResponse;
import com.eventticketing.admin.client.dto.HallResponse;
import com.eventticketing.admin.client.dto.PricingItem;
import com.eventticketing.admin.client.dto.PricingResponse;
import com.eventticketing.admin.client.dto.SectionResponse;
import com.eventticketing.admin.client.dto.SetEventPricingRequest;
import com.eventticketing.admin.client.dto.UpdateEventStatusRequest;
import com.eventticketing.admin.web.form.EventForm;
import com.eventticketing.admin.web.form.PricingForm;
import jakarta.validation.Valid;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.validation.BindingResult;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseBody;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

import java.io.IOException;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

@Controller
@RequestMapping("/events")
public class EventController {

    private static final DateTimeFormatter LOCAL = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm");
    private static final List<String> STATUSES = List.of("DRAFT", "PUBLISHED", "CANCELLED", "SOLD_OUT");

    private final TicketingClient client;

    public EventController(TicketingClient client) {
        this.client = client;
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
            EventResponse created = client.createEvent(toCreateRequest(form));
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
        model.addAttribute("event", client.getEvent(id));
        model.addAttribute("now", Instant.now());
        model.addAttribute("layoutsEnabled", true);
        model.addAttribute("statuses", STATUSES);
        return "events/view";
    }

    @GetMapping("/{id}/edit")
    public String editForm(@PathVariable Long id, Model model) {
        EventResponse event = client.getEvent(id);
        EventForm form = new EventForm();
        form.setName(event.name());
        form.setDescription(event.description());
        form.setCategory(event.category());
        form.setImageUrl(event.imageUrl());
        form.setTagline(event.tagline());
        form.setFeatured(Boolean.TRUE.equals(event.featured()));
        form.setTags(joinTags(event.tags()));
        form.setStartAt(toLocal(event.startAt()));
        form.setEndAt(toLocal(event.endAt()));
        form.setOrganizerId(event.organizer() != null ? event.organizer().id() : null);
        form.setMaxTicketsPerBooking(event.maxTicketsPerBooking());
        form.setViewerMode((event.allowViewSwitch() ? "BOTH_" : "") + (event.seatMap3d() ? "3D" : "2D"));
        form.setHallId(event.hall() != null ? event.hall().id() : null);
        form.setLayoutId(event.layoutId());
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
        boolean switching = !Objects.equals(form.getHallId(), saved.hall().id())
                || (form.getLayoutId() != null && !Objects.equals(form.getLayoutId(), saved.effectiveLayoutId()));
        if (binding.hasErrors() || (switching && (layoutBlock(saved) != null
                || !confirmationKey(saved, form).equals(layoutConfirmation)))) {
            model.addAttribute("id", id);
            setLayoutContext(model, saved);
            if (!binding.hasErrors()) {
                model.addAttribute("error", layoutBlock(saved) != null ? layoutBlock(saved) :
                        "Review the current layout and prices, then confirm the switch before saving.");
            }
            addFormOptions(model);
            return "events/form";
        }
        try {
            client.updateEvent(id, toCreateRequest(form));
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

    @GetMapping("/{id}/pricing")
    public String pricingForm(@PathVariable Long id, Model model) {
        EventResponse event = client.getEvent(id);
        HallResponse hall = client.getHall(event.effectiveLayoutId());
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
        HallResponse hall = client.getHall(event.effectiveLayoutId());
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

    /**
     * File picker in the event form posts here. Admin forwards the multipart to the backend's
     * uploads endpoint and returns the resulting URL so the browser can fill the imageUrl field
     * and show a preview. CSRF-protected like every other admin POST.
     */
    @PostMapping("/upload-image")
    @ResponseBody
    public ResponseEntity<Map<String, String>> uploadImage(@RequestParam("file") MultipartFile file) throws IOException {
        if (file == null || file.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Choose an image first."));
        }
        // The servlet accepts larger hall videos. Keep photos at the image API's 10 MiB limit.
        if (file.getSize() > 10L * 1024 * 1024) {
            return ResponseEntity.status(413).body(Map.of("error", "Choose an image up to 10 MB."));
        }
        try {
            Map<String, String> body = client.uploadImage(file.getBytes(),
                    file.getOriginalFilename() == null ? "upload" : file.getOriginalFilename(),
                    file.getContentType());
            return ResponseEntity.ok(body);
        } catch (TicketingApiException ex) {
            return ResponseEntity.status(ex.getStatus()).body(Map.of("error", ex.getMessage()));
        }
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
        model.addAttribute("organizers", client.listOrganizers());
        model.addAttribute("halls", client.listHalls());
        model.addAttribute("layoutsEnabled", true);
    }

    private static String layoutBlock(EventResponse event) {
        if (!"DRAFT".equals(event.status())) return "Only drafts can switch halls or layouts.";
        return event.layoutEdit() == null ? null : event.layoutEdit().blockReason();
    }

    private static int priceCount(EventResponse event) {
        return event.pricing() == null ? 0 : event.pricing().size();
    }

    private static int overrideCount(EventResponse event) {
        return event.layoutEdit() == null ? 0 : event.layoutEdit().tableOverrides();
    }

    // A confirmation for another layout or an old price count must not clear the current prices.
    private static String confirmationKey(EventResponse saved, EventForm form) {
        return saved.effectiveLayoutId() + ":" + priceCount(saved) + ":" + overrideCount(saved) + ":"
                + form.getHallId() + ":" + Objects.toString(form.getLayoutId(), "");
    }

    private void setLayoutContext(Model model, EventResponse event) {
        model.addAttribute("savedHallId", event.hall() != null ? event.hall().id() : null);
        model.addAttribute("savedHallName", event.hall() != null ? event.hall().name() : null);
        model.addAttribute("savedLayoutId", event.effectiveLayoutId());
        model.addAttribute("savedLayoutName", event.layoutName());
        model.addAttribute("layoutLocked", layoutBlock(event) != null);
        model.addAttribute("layoutBlock", layoutBlock(event));
        model.addAttribute("priceCount", priceCount(event));
        model.addAttribute("overrideCount", overrideCount(event));
        model.addAttribute("importedTickets", event.layoutEdit() != null && event.layoutEdit().importedTickets());
    }

    private CreateEventRequest toCreateRequest(EventForm form) {
        return new CreateEventRequest(
                form.getName(), form.getDescription(), form.getCategory(),
                form.getImageUrl(), form.getTagline(), form.isFeatured(),
                parseTags(form.getTags()),
                toInstant(form.getStartAt()), toInstant(form.getEndAt()),
                form.getOrganizerId(), form.getHallId(), null, form.getMaxTicketsPerBooking(), form.isSeatMap3d(),
                form.getLayoutId(), form.isAllowViewSwitch());
    }

    /** Operator types "music, outdoor, family"; the API takes a set, deduped and trimmed. */
    static Set<String> parseTags(String raw) {
        if (raw == null || raw.isBlank()) {
            return Set.of();
        }
        Set<String> tags = new LinkedHashSet<>();
        for (String part : raw.split(",")) {
            String tag = part.trim();
            if (!tag.isEmpty()) {
                tags.add(tag);
            }
        }
        return tags;
    }

    private static String joinTags(Set<String> tags) {
        if (tags == null || tags.isEmpty()) {
            return "";
        }
        return String.join(", ", tags);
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
                row.setCurrency(section.currency());
                // Prefill with this event's configured price; blank until the admin sets one,
                // because a section has no price of its own.
                row.setPrice(pricedBySection.get(section.id()));
                form.getSections().add(row);
            }
        }
        return form;
    }

    private static Instant toInstant(String localDateTime) {
        return LocalDateTime.parse(localDateTime).toInstant(ZoneOffset.UTC);
    }

    private static String toLocal(Instant instant) {
        return instant == null ? "" : LocalDateTime.ofInstant(instant, ZoneOffset.UTC).format(LOCAL);
    }
}
