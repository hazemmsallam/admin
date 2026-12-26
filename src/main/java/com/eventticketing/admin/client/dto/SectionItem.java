package com.eventticketing.admin.client.dto;

import java.math.BigDecimal;
import java.util.List;

/**
 * One section sent to the ticketing API in the full-hall reconcile. Enum values as strings.
 * Carries no price — prices are set per event, not on the venue.
 */
public record SectionItem(
        Long id,
        String name,
        String bookingMode,
        String currency,
        Integer capacity,
        String shapeKind,
        List<PointItem> points,
        String color,
        String clientKey,
        BigDecimal serviceFeePerTicket,
        SectionTiering tiering, String surfaceKey,
        @com.fasterxml.jackson.annotation.JsonInclude(com.fasterxml.jackson.annotation.JsonInclude.Include.NON_EMPTY) List<String> additionalSurfaceKeys
) {
    public SectionItem(Long id, String name, String bookingMode, String currency, Integer capacity, String shapeKind, List<PointItem> points, String color, String clientKey, BigDecimal serviceFeePerTicket, SectionTiering tiering, String surfaceKey) {
        this(id, name, bookingMode, currency, capacity, shapeKind, points, color, clientKey, serviceFeePerTicket, tiering, surfaceKey, null);
    }

}
