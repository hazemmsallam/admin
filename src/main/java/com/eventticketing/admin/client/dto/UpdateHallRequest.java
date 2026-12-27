package com.eventticketing.admin.client.dto;

public record UpdateHallRequest(String name, String address, String googleMapsUrl, String hallType) {
}
