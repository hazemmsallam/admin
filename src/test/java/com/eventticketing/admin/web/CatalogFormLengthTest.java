package com.eventticketing.admin.web;

import com.eventticketing.admin.web.form.EventForm;
import com.eventticketing.admin.web.form.HallEditForm;
import com.eventticketing.admin.web.form.HallForm;
import com.eventticketing.admin.web.form.OrganizerForm;
import jakarta.validation.Validation;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class CatalogFormLengthTest {
    @Test void formsMatchTheCatalogNameAndDescriptionLimits() {
        try (var factory = Validation.buildDefaultValidatorFactory()) {
            var validator = factory.getValidator();
            for (var type : new Class<?>[]{EventForm.class, HallForm.class, HallEditForm.class, OrganizerForm.class}) {
                assertThat(validator.validateValue(type, "name", "ن".repeat(255))).isEmpty();
                assertThat(validator.validateValue(type, "name", "ن".repeat(256))).isNotEmpty();
            }
            assertThat(validator.validateValue(EventForm.class, "description", "a".repeat(2000))).isEmpty();
            assertThat(validator.validateValue(EventForm.class, "description", "a".repeat(2001))).isNotEmpty();
        }
    }
}
