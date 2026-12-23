package com.eventticketing.admin.client.dto;

/** Table sales fields are absent on legacy drawings and non-table objects. */
public record LayoutObjectResponse(
        Long id,
        String objectType,
        String shape,
        String label,
        Integer layoutX,
        Integer layoutY,
        Integer layoutZ,
        Integer rotationDegrees,
        Integer layoutWidth,
        Integer layoutDepth,
        Integer objectHeight,
        String tableKey,
        Long sectionId,
        String sellingMode,
        String ticketMode,
        Integer guestCapacity
) {
}
