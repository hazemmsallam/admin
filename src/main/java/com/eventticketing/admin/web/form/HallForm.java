package com.eventticketing.admin.web.form;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import jakarta.validation.constraints.Pattern;
import lombok.Data;

/** Hall creation form. A seated hall can start empty or with a generated grid; non-seated halls use capacity. */
@Data
public class HallForm {

    @NotBlank
    @Size(max = 255)
    private String name;

    @Size(max = 255)
    private String address;
    private String googleMapsUrl;

    @Pattern(regexp = "REGULAR|AMPHITHEATER|STADIUM", message = "Choose a hall type.")
    private String hallType = "REGULAR";

    private boolean seated;

    // Seated layout
    private Integer numRows;
    private Integer numColumns;

    // Non-seated
    private Integer capacity;

    /** JSON array of the visually-arranged seats (keyed by row/column), applied after creation. */
    private String layoutJson;
}
