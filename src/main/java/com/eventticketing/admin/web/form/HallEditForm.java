package com.eventticketing.admin.web.form;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import jakarta.validation.constraints.Pattern;
import lombok.Data;

@Data
public class HallEditForm {

    @NotBlank
    @Size(max = 255)
    private String name;

    @Size(max = 255)
    private String address;
    private String googleMapsUrl;

    @Pattern(regexp = "REGULAR|AMPHITHEATER|STADIUM", message = "Choose a hall type.")
    private String hallType;
}
