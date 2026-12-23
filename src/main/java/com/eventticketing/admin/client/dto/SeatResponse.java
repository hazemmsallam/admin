package com.eventticketing.admin.client.dto;

public record SeatResponse(
        Long id,
        String label,
        String rowLabel,
        Integer rowIndex,
        Integer seatNumber,
        Integer layoutX,
        Integer layoutY,
        Integer rotationDegrees,
        Integer layoutWidth,
        Integer layoutHeight,
        String sectionName,
        Long sectionId,
        Integer assignmentBlock,
        Integer assignmentPosition,
        String tableKey,
        String standKey
) {
    public SeatResponse(Long id, String label, String rowLabel, Integer rowIndex, Integer seatNumber,
                        Integer layoutX, Integer layoutY, Integer rotationDegrees, Integer layoutWidth,
                        Integer layoutHeight, String sectionName, Long sectionId) {
        this(id, label, rowLabel, rowIndex, seatNumber, layoutX, layoutY, rotationDegrees,
                layoutWidth, layoutHeight, sectionName, sectionId, null, null, null, null);
    }
}
