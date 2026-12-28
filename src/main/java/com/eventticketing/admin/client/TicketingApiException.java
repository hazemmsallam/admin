package com.eventticketing.admin.client;

/** Carries a user-facing message extracted from a failed event-ticketing API call. */
public class TicketingApiException extends RuntimeException {

    private final int status;
    private final String code;

    public TicketingApiException(int status, String message) {
        this(status, message, null);
    }

    public TicketingApiException(int status, String message, String code) {
        super(message);
        this.code = code;
        this.status = status;
    }

    public String getCode() {
        return code;
    }

    public int getStatus() {
        return status;
    }
}
