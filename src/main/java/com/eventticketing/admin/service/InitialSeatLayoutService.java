package com.eventticketing.admin.service;

import org.springframework.stereotype.Service;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.eventticketing.admin.client.HallClient;
import com.eventticketing.admin.client.dto.HallResponse;
import com.eventticketing.admin.client.dto.SeatBuildItem;
import com.eventticketing.admin.client.dto.SeatLayoutItem;
import com.eventticketing.admin.client.dto.SeatResponse;
import com.eventticketing.admin.client.dto.UpdateSeatLayoutRequest;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
public class InitialSeatLayoutService {
    private final HallClient client;
    private final ObjectMapper objectMapper;

    public InitialSeatLayoutService(HallClient client, ObjectMapper objectMapper) {
        this.client = client;
        this.objectMapper = objectMapper;
    }

    /** Applies legacy builder coordinates after the backend has allocated persistent seat IDs. */
    public boolean apply(HallResponse created, String layoutJson) throws JsonProcessingException {
        if (layoutJson == null || layoutJson.isBlank()) return false;
        List<SeatBuildItem> builds =
                objectMapper.readValue(layoutJson, new TypeReference<List<SeatBuildItem>>() {});
        if (builds.isEmpty()) {
            return false;
        }
        Map<String, Long> idByKey = new HashMap<>();
        for (SeatResponse seat : created.seats()) {
            idByKey.put(seat.rowIndex() + ":" + seat.seatNumber(), seat.id());
        }
        List<SeatLayoutItem> items = new ArrayList<>();
        for (SeatBuildItem b : builds) {
            Long seatId = idByKey.get(b.r() + ":" + b.c());
            if (seatId != null) {
                items.add(new SeatLayoutItem(seatId, b.x(), b.y(), b.rot(), b.w(), b.h(),
                        blankToNull(b.section())));
            }
        }
        if (items.isEmpty()) {
            return false;
        }
        client.updateHallLayout(created.id(),
                new UpdateSeatLayoutRequest(created.layoutWidth(), created.layoutHeight(), items));
        return true;
    }

    private static String blankToNull(String value) {
        return (value == null || value.isBlank()) ? null : value.trim();
    }
}
