package com.eventticketing.admin.web;

import com.eventticketing.admin.service.ImportPreviewService;
import com.eventticketing.admin.service.ImportPreviewService.Pending;
import jakarta.servlet.http.HttpSession;
import org.springframework.stereotype.Component;
import org.springframework.web.util.WebUtils;

@Component
final class SessionImportReceipts {
    private static final String PENDING = SessionImportReceipts.class.getName() + ".pending";
    private final ImportPreviewService approvals;

    SessionImportReceipts(ImportPreviewService approvals) {
        this.approvals = approvals;
    }

    void replace(HttpSession session, Pending pending) {
        synchronized (WebUtils.getSessionMutex(session)) {
            if (pending == null) session.removeAttribute(PENDING);
            else session.setAttribute(PENDING, pending);
        }
    }

    String consume(HttpSession session, long eventId, byte[] bytes, String receipt, boolean verified) {
        synchronized (WebUtils.getSessionMutex(session)) {
            String token = approvals.verify((Pending) session.getAttribute(PENDING), eventId, bytes, receipt, verified);
            session.removeAttribute(PENDING);
            return token;
        }
    }
}
