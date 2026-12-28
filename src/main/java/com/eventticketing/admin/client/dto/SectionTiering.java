package com.eventticketing.admin.client.dto;

import java.util.Map;

/** Optional 3D risers for a seated section. Heights are keyed by level, starting at 1. */
public record SectionTiering(
        String mode,
        String setting,
        Integer angle,
        Integer rise,
        Integer base,
        Map<String, Integer> heights,
        String structure
) {
}
