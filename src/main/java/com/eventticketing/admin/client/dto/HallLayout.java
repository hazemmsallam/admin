package com.eventticketing.admin.client.dto;

/** One independently editable seat map, owned by the physical hall. */
public record HallLayout(
        Long id,
        Long hallId,
        String name,
        boolean defaultLayout,
        int capacity,
        long seatCount,
        long tableCount,
        boolean inUse
) {}
