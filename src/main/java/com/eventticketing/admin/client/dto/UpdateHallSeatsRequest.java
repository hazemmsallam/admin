package com.eventticketing.admin.client.dto;

import com.fasterxml.jackson.annotation.JsonInclude;

import java.util.List;

public record UpdateHallSeatsRequest(
        Integer layoutWidth,
        Integer layoutHeight,
        List<SeatEditItem> seats,
        List<LayoutObjectItem> layoutObjects,
        List<SectionItem> sections,
        List<PointItem> stagePoints,
        String venueStyle,
        @JsonInclude(JsonInclude.Include.NON_DEFAULT) boolean confirmTableChanges,
        @JsonInclude(JsonInclude.Include.NON_NULL) List<StandItem> stands
) {
}
