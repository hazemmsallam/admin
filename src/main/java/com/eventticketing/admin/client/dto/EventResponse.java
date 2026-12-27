package com.eventticketing.admin.client.dto;

import java.time.Instant;
import java.util.List;
import java.util.Set;

public record EventResponse(
        Long id,
        String name,
        String description,
        String category,
        String imageUrl,
        String tagline,
        Boolean featured,
        Set<String> tags,
        Instant startAt,
        Instant endAt,
        String status,
        Integer maxCapacity,
        Integer maxTicketsPerBooking,
        boolean seatMap3d,
        boolean allowViewSwitch,
        OrganizerResponse organizer,
        HallSummaryResponse hall,
        List<PricingResponse> pricing,
        Long layoutId,
        String layoutName,
        LayoutEdit layoutEdit
) {
    public record LayoutEdit(String blockReason, boolean importedTickets, int tableOverrides) {}

    /** Older API responses used the hall itself as the only map. */
    public Long effectiveLayoutId() {
        return layoutId != null ? layoutId : hall.id();
    }
}
