package com.eventticketing.admin.web;

import com.eventticketing.admin.client.TicketingApiException;
import com.eventticketing.admin.client.TicketingClient;
import com.eventticketing.admin.client.dto.CreateHallRequest;
import com.eventticketing.admin.client.dto.HallImages;
import com.eventticketing.admin.client.dto.HallLayout;
import com.eventticketing.admin.client.dto.HallResponse;
import com.eventticketing.admin.client.dto.SeatBuildItem;
import com.eventticketing.admin.client.dto.SeatLayoutItem;
import com.eventticketing.admin.client.dto.SeatResponse;
import com.eventticketing.admin.client.dto.UpdateHallRequest;
import com.eventticketing.admin.client.dto.UpdateHallSeatsRequest;
import com.eventticketing.admin.client.dto.UpdateSeatLayoutRequest;
import com.eventticketing.admin.web.form.HallEditForm;
import com.eventticketing.admin.web.form.HallForm;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.validation.Valid;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.MediaTypeFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.validation.BindingResult;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseBody;
import org.springframework.web.client.RestClientException;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Controller
@RequestMapping("/halls")
public class HallController {

    private final TicketingClient client;
    private final ObjectMapper objectMapper;

    public HallController(TicketingClient client, ObjectMapper objectMapper) {
        this.client = client;
        this.objectMapper = objectMapper;
    }

    // File-backed templates can be refreshed before the admin is restarted.
    @ModelAttribute("hallTypesEnabled")
    public boolean hallTypesEnabled() {
        return true;
    }

    @GetMapping
    public String list(Model model) {
        model.addAttribute("halls", client.listHalls());
        model.addAttribute("layoutsEnabled", true);
        return "halls/list";
    }

    @GetMapping("/new")
    public String createForm(Model model) {
        model.addAttribute("hall", new HallForm());
        return "halls/form";
    }

    @PostMapping
    public String create(@Valid @ModelAttribute("hall") HallForm form, BindingResult binding,
                         Model model, RedirectAttributes ra) {
        if (binding.hasErrors()) {
            return "halls/form";
        }
        HallResponse created;
        try {
            created = client.createHall(toCreateRequest(form));
        } catch (TicketingApiException ex) {
            model.addAttribute("error", ex.getMessage());
            return "halls/form";
        }
        ra.addFlashAttribute("success", "Hall created.");
        if (created.seated()) {
            // Apply the layout the admin arranged in the builder; if none/failed, open the editor.
            boolean applied = applyBuilderLayout(created, form.getLayoutJson(), ra);
            return applied
                    ? "redirect:/halls/" + created.id()
                    : "redirect:/halls/" + created.id() + "?edit=true";
        }
        return "redirect:/halls";
    }

    @GetMapping("/{id}")
    public String view(@PathVariable Long id, Model model) {
        HallResponse hall = client.getHall(id);
        model.addAttribute("hall", hall);
        model.addAttribute("ownerId", hall.hallId() != null ? hall.hallId() : id);
        if (hall.seated() && hall.hallId() != null) {
            try {
                model.addAttribute("layouts", client.hallLayouts(id));
            } catch (TicketingApiException | RestClientException ex) {
                model.addAttribute("layoutListError", "Could not load the other layouts. Refresh to try again.");
            }
        }
        // File-backed templates can be newer than the running admin's DTOs.
        model.addAttribute("tableSalesEnabled", true);
        if (hall.stands() != null) model.addAttribute("standsJson", writeJsonOrEmpty(hall.stands()));
        if (hall.stadiumDesign() != null) model.addAttribute("stadiumDesign", hall.stadiumDesign().toString());
        model.addAttribute("hallImages", hall.imageUrls());
        model.addAttribute("stageJson", writeJsonOrEmpty(hall.stagePoints()));
        model.addAttribute("sectionsJson", writeJsonOrEmpty(hall.sections()));
        return "halls/view";
    }

    @GetMapping("/{id}/builder")
    public String hallBuilder(@PathVariable Long id, Model model) throws com.fasterxml.jackson.core.JsonProcessingException {
        HallResponse hall = client.getHall(id);
        if (!hall.seated() || !"REGULAR".equals(hall.hallType())) return "redirect:/halls/" + id;
        model.addAttribute("hall", hall);
        boolean existing = hall.hallDesign() == null && (!hall.seats().isEmpty()
                || hall.sections() != null && !hall.sections().isEmpty()
                || hall.stands() != null && !hall.stands().isEmpty()
                || hall.layoutObjects() != null && !hall.layoutObjects().isEmpty()
                || hall.stagePoints() != null && !hall.stagePoints().isEmpty());
        boolean shared = hall.stands() != null && !hall.stands().isEmpty()
                && (hall.architectureTemplate() == null || "STANDARD".equals(hall.architectureTemplate())
                    || "CUSTOM".equals(hall.architectureTemplate()))
                && hall.layoutWidth() != null && hall.layoutHeight() != null
                && hall.layoutWidth() <= 2400 && hall.layoutHeight() <= 2400
                && hall.seats().size() <= 5000;
        if (existing && !shared) return "halls/builder-new";
        model.addAttribute("layoutJson", objectMapper.writeValueAsString(hall));
        return "halls/builder";
    }

    @PostMapping("/{id}/builder/new")
    public String newBuilderLayout(@PathVariable Long id, @RequestParam String name, RedirectAttributes ra) {
        HallResponse hall = client.getHall(id);
        if (!hall.seated() || !"REGULAR".equals(hall.hallType())) return "redirect:/halls/" + id;
        String redirect = createLayout(id, name, false, false, ra);
        return redirect.replace("?edit=true", "/builder");
    }

    @GetMapping("/{id}/layouts")
    @ResponseBody
    public ResponseEntity<List<HallLayout>> layouts(@PathVariable Long id) {
        try {
            return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(client.hallLayouts(id));
        } catch (TicketingApiException | RestClientException ex) {
            return ResponseEntity.status(502).build();
        }
    }

    @PostMapping("/{id}/layouts/clone")
    public String cloneLayout(@PathVariable Long id, @RequestParam String name,
                              @RequestParam(defaultValue = "false") boolean defaultLayout, RedirectAttributes ra) {
        return createLayout(id, name, defaultLayout, true, ra);
    }

    @PostMapping("/{id}/layouts")
    public String blankLayout(@PathVariable Long id, @RequestParam String name,
                              @RequestParam(defaultValue = "false") boolean defaultLayout, RedirectAttributes ra) {
        return createLayout(id, name, defaultLayout, false, ra);
    }

    private String createLayout(Long id, String name, boolean defaultLayout, boolean clone, RedirectAttributes ra) {
        String label = name.strip();
        if (label.isEmpty() || label.length() > 100) {
            ra.addFlashAttribute("error", "Enter a layout name between 1 and 100 characters.");
            return "redirect:/halls/" + id;
        }
        try {
            HallLayout copy = client.createLayout(id, label, defaultLayout, clone);
            if (copy == null || copy.id() == null) throw new RestClientException("Missing layout");
            ra.addFlashAttribute("success", (clone ? "Layout cloned. " : "Layout created. ")
                    + "You can now edit " + copy.name() + ".");
            return "redirect:/halls/" + copy.id() + "?edit=true";
        } catch (TicketingApiException ex) {
            ra.addFlashAttribute("error", ex.getMessage());
        } catch (RestClientException ex) {
            ra.addFlashAttribute("error", "Could not confirm creation. Check the layout list before trying again.");
        }
        return "redirect:/halls/" + id;
    }

    @PostMapping("/{id}/layouts/default")
    public String setDefaultLayout(@PathVariable Long id, RedirectAttributes ra) {
        try {
            client.setDefaultLayout(id);
            ra.addFlashAttribute("success", "This layout is now the default for new events. Existing events keep their layouts.");
        } catch (TicketingApiException ex) {
            ra.addFlashAttribute("error", ex.getMessage());
        } catch (RestClientException ex) {
            ra.addFlashAttribute("error", "Could not confirm the default layout. Check the list and try again.");
        }
        return "redirect:/halls/" + id;
    }

    private String writeJsonOrEmpty(Object value) {
        try {
            // These JSON blocks are read as raw script text by the HTML parser.
            return objectMapper.writeValueAsString(value != null ? value : java.util.List.of())
                    .replace("<", "\\u003c").replace(">", "\\u003e").replace("&", "\\u0026");
        } catch (Exception ex) {
            return "[]";
        }
    }

    @GetMapping("/{id}/edit")
    public String editForm(@PathVariable Long id, Model model) {
        HallResponse hall = client.getHall(id);
        HallEditForm form = new HallEditForm();
        form.setName(hall.name());
        form.setAddress(hall.address());
        form.setGoogleMapsUrl(hall.googleMapsUrl());
        form.setHallType(hall.hallType());
        model.addAttribute("hall", form);
        model.addAttribute("id", id);
        return "halls/edit";
    }

    @PostMapping("/{id}")
    public String update(@PathVariable Long id, @Valid @ModelAttribute("hall") HallEditForm form,
                         BindingResult binding, Model model, RedirectAttributes ra) {
        if (binding.hasErrors()) {
            model.addAttribute("id", id);
            return "halls/edit";
        }
        try {
            client.updateHall(id, new UpdateHallRequest(form.getName(), form.getAddress(), form.getGoogleMapsUrl(), form.getHallType()));
        } catch (TicketingApiException ex) {
            model.addAttribute("id", id);
            model.addAttribute("error", ex.getMessage());
            return "halls/edit";
        }
        ra.addFlashAttribute("success", "Hall updated.");
        return "redirect:/halls";
    }

    @PostMapping("/{id}/layout")
    @ResponseBody
    public ResponseEntity<HallResponse> updateLayout(@PathVariable Long id,
                                                     @RequestBody UpdateSeatLayoutRequest request) {
        return ResponseEntity.ok(client.updateHallLayout(id, request));
    }

    @PostMapping("/{id}/images")
    @ResponseBody
    public ResponseEntity<?> updateImages(@PathVariable Long id, @RequestBody HallImages request) {
        if (!request.valid()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Choose up to 10 distinct uploaded photos."));
        }
        try {
            return ResponseEntity.ok(client.updateHallImages(id, request));
        } catch (TicketingApiException ex) {
            return ResponseEntity.status(ex.getStatus()).body(Map.of("error", ex.getMessage()));
        }
    }

    // Browser previews use the authenticated admin origin, even when the API
    // hostname is reachable only from the admin server.
    @GetMapping("/images/{filename}")
    @ResponseBody
    public ResponseEntity<byte[]> previewImage(@PathVariable String filename) {
        if (!HallImages.accepts("/uploads/" + filename)) return ResponseEntity.notFound().build();
        try {
            return ResponseEntity.ok()
                    .contentType(MediaTypeFactory.getMediaType(filename).orElse(MediaType.APPLICATION_OCTET_STREAM))
                    .body(client.getHallImage(filename));
        } catch (TicketingApiException ex) {
            return ResponseEntity.status(ex.getStatus()).build();
        }
    }

    @PostMapping("/assignment-preview")
    @ResponseBody
    public ResponseEntity<?> previewAssignment(@RequestBody JsonNode draft) {
        try {
            JsonNode result = client.previewAssignment(draft);
            if (result == null || !result.isObject()) throw new RestClientException("Missing assignment preview");
            return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(result);
        } catch (TicketingApiException ex) {
            String message = ex.getStatus() >= 500 || ex.getMessage() == null
                    ? "Assignment preview is unavailable." : ex.getMessage();
            return ResponseEntity.status(ex.getStatus()).body(Map.of("error", message));
        } catch (RestClientException ex) {
            return ResponseEntity.status(502).body(Map.of("error", "Assignment preview is unavailable."));
        }
    }

    @PostMapping("/{id}/seats")
    @ResponseBody
    public ResponseEntity<?> updateSeats(@PathVariable Long id,
                                         @RequestBody UpdateHallSeatsRequest request) {
        try {
            return ResponseEntity.ok(client.updateHallSeats(id, request));
        } catch (TicketingApiException ex) {
            // Surface the API's message (e.g. "Cannot delete seats that have bookings: ...").
            return ResponseEntity.badRequest().body(ex.getMessage());
        }
    }

    @PostMapping("/{id}/delete")
    public String delete(@PathVariable Long id, RedirectAttributes ra) {
        try {
            client.deleteHall(id);
            ra.addFlashAttribute("success", "Hall deleted.");
        } catch (TicketingApiException ex) {
            ra.addFlashAttribute("error", ex.getMessage());
        }
        return "redirect:/halls";
    }

    /**
     * Maps the builder's row/column-keyed seats onto the generated seat IDs and pushes them
     * to the layout endpoint. Returns true if a layout was applied. A failure here is
     * non-fatal: the hall already exists with its default layout, so the caller falls back
     * to the interactive editor.
     */
    private boolean applyBuilderLayout(HallResponse created, String layoutJson, RedirectAttributes ra) {
        if (layoutJson == null || layoutJson.isBlank()) {
            return false;
        }
        try {
            List<SeatBuildItem> builds =
                    objectMapper.readValue(layoutJson, new TypeReference<List<SeatBuildItem>>() {});
            if (builds.isEmpty()) {
                return false;
            }
            Map<String, Long> idByKey = new HashMap<>();
            for (SeatResponse seat : created.seats()) {
                idByKey.put(seat.rowIndex() + ":" + seat.seatNumber(), seat.id());
            }
            List<SeatLayoutItem> items = new ArrayList<>();
            for (SeatBuildItem b : builds) {
                Long seatId = idByKey.get(b.r() + ":" + b.c());
                if (seatId != null) {
                    items.add(new SeatLayoutItem(seatId, b.x(), b.y(), b.rot(), b.w(), b.h(),
                            blankToNull(b.section())));
                }
            }
            if (items.isEmpty()) {
                return false;
            }
            client.updateHallLayout(created.id(),
                    new UpdateSeatLayoutRequest(created.layoutWidth(), created.layoutHeight(), items));
            return true;
        } catch (Exception ex) {
            ra.addFlashAttribute("error",
                    "Hall created, but the arranged layout could not be applied: " + ex.getMessage());
            return false;
        }
    }

    private static String blankToNull(String value) {
        return (value == null || value.isBlank()) ? null : value.trim();
    }

    private CreateHallRequest toCreateRequest(HallForm form) {
        if (!form.isSeated()) {
            return new CreateHallRequest(form.getName(), form.getAddress(), form.getGoogleMapsUrl(), false,
                    null, null, null, form.getCapacity(), form.getHallType());
        }
        return new CreateHallRequest(form.getName(), form.getAddress(), form.getGoogleMapsUrl(), true,
                form.getNumRows(), form.getNumColumns(), null, null, form.getHallType());
    }
}
