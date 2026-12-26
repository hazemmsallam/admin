package com.eventticketing.admin.client.dto;

import com.fasterxml.jackson.databind.JsonNode;

import java.util.List;

public record HallResponse(
        Long id,
        String name,
        String address,
        Integer capacity,
        boolean seated,
        Integer numRows,
        Integer numColumns,
        String numberingScheme,
        Integer layoutWidth,
        Integer layoutHeight,
        List<SeatResponse> seats,
        List<LayoutObjectResponse> layoutObjects,
        List<SectionResponse> sections,
        List<PointItem> stagePoints,
        String venueStyle,
        List<String> imageUrls,
        Long hallId,
        String layoutName,
        boolean defaultLayout,
        List<StandItem> stands,
        String hallType,
        String architectureTemplate, String rendererKey, Integer rendererVersion,
        // Choices of the stadium builder, passed on as they are. The API checks them.
        JsonNode stadiumDesign
) {
    public HallResponse {
        if (imageUrls == null) imageUrls = List.of();
        if (hallType == null) hallType = "REGULAR";
    }
}
