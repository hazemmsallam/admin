package com.eventticketing.admin.client.dto;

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
        List<StandItem> stands
) {
    public HallResponse {
        if (imageUrls == null) imageUrls = List.of();
    }
}
