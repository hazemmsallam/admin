package com.eventticketing.admin.client.dto;

import java.math.BigDecimal;
import java.util.List;

/** A hall section as returned by the ticketing API. Prices live on the event, not here. */
public record SectionResponse(
        Long id,
        String name,
        String bookingMode,
        String currency,
        Integer capacity,
        String shapeKind,
        List<PointItem> points,
        String color,
        BigDecimal serviceFeePerTicket,
        SectionTiering tiering, String surfaceKey,
        @com.fasterxml.jackson.annotation.JsonInclude(com.fasterxml.jackson.annotation.JsonInclude.Include.NON_EMPTY) List<String> additionalSurfaceKeys
) {
    public SectionResponse(Long id, String name, String bookingMode, String currency, Integer capacity, String shapeKind, List<PointItem> points, String color, BigDecimal serviceFeePerTicket, SectionTiering tiering, String surfaceKey) {
        this(id, name, bookingMode, currency, capacity, shapeKind, points, color, serviceFeePerTicket, tiering, surfaceKey, null);
    }

}
