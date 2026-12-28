package com.eventticketing.admin.web;

import com.eventticketing.admin.client.dto.EventResponse;
import com.eventticketing.admin.web.form.EventForm;

import java.util.Objects;

/** Form confirmation for changing a draft event. Backend re-checks eligibility on save. */
final class LayoutSwitchReview {
    private LayoutSwitchReview() {}

    static boolean switching(EventResponse saved, EventForm form) {
        return !Objects.equals(form.getHallId(), saved.hall().id())
                || (form.getLayoutId() != null && !Objects.equals(form.getLayoutId(), saved.effectiveLayoutId()));
    }

    static String layoutBlock(EventResponse event) {
        if (!"DRAFT".equals(event.status())) return "Only drafts can switch halls or layouts.";
        return event.layoutEdit() == null ? null : event.layoutEdit().blockReason();
    }

    static int priceCount(EventResponse event) {
        return event.pricing() == null ? 0 : event.pricing().size();
    }

    static int overrideCount(EventResponse event) {
        return event.layoutEdit() == null ? 0 : event.layoutEdit().tableOverrides();
    }

    // A confirmation for another layout or an old price count must not clear the current prices.
    static String confirmationKey(EventResponse saved, EventForm form) {
        return saved.effectiveLayoutId() + ":" + priceCount(saved) + ":" + overrideCount(saved) + ":"
                + form.getHallId() + ":" + Objects.toString(form.getLayoutId(), "");
    }
}
