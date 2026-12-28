package com.eventticketing.admin.client.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.databind.JsonNode;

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
        @JsonInclude(JsonInclude.Include.NON_NULL) List<StandItem> stands,
        @JsonInclude(JsonInclude.Include.NON_NULL) String architectureTemplate,
        @JsonInclude(JsonInclude.Include.NON_NULL) JsonNode stadiumDesign,
        @JsonInclude(JsonInclude.Include.NON_NULL) JsonNode hallDesign,
        @JsonInclude(JsonInclude.Include.NON_EMPTY) List<String> confirmedRemovedSurfaceKeys
) {
}
