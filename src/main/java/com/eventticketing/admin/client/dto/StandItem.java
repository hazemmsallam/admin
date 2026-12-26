package com.eventticketing.admin.client.dto;

import java.util.List;

/** Physical stand on the layout, independent from event pricing. */
public record StandItem(String key, String name, List<PointItem> points, SectionTiering tiering,
                        String type, Integer steps, boolean empty) {}
