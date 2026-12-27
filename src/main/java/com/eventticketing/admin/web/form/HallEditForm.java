package com.eventticketing.admin.web.form;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import lombok.Data;

@Data
public class HallEditForm {

    @NotBlank
    private String name;

    private String address;
    private String googleMapsUrl;

    @Pattern(regexp = "REGULAR|AMPHITHEATER|STADIUM", message = "Choose a hall type.")
    private String hallType;
}
