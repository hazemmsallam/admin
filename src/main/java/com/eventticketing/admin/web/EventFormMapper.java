package com.eventticketing.admin.web;

import com.eventticketing.admin.client.dto.CreateEventRequest;
import com.eventticketing.admin.client.dto.EventResponse;
import com.eventticketing.admin.web.form.EventForm;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.LinkedHashSet;
import java.util.Set;

final class EventFormMapper {
    private EventFormMapper() {}

    private static final DateTimeFormatter LOCAL = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm");

    static EventForm toForm(EventResponse event) {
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
        return form;
    }

    static CreateEventRequest toCreateRequest(EventForm form) {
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

    private static Instant toInstant(String localDateTime) {
        return LocalDateTime.parse(localDateTime).toInstant(ZoneOffset.UTC);
    }

    private static String toLocal(Instant instant) {
        return instant == null ? "" : LocalDateTime.ofInstant(instant, ZoneOffset.UTC).format(LOCAL);
    }
}
