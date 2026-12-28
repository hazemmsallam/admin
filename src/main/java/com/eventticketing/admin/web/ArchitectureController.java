package com.eventticketing.admin.web;

import com.eventticketing.admin.client.ArchitectureClient.Model;
import com.eventticketing.admin.client.ArchitectureClient;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/architecture-templates")
public class ArchitectureController {
    private final ArchitectureClient templates;

    public ArchitectureController(ArchitectureClient templates) {
        this.templates = templates;
    }

    @GetMapping
    public ResponseEntity<Model[]> list() {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(
                templates.list());
    }

    @PutMapping("/{code:[A-Z][A-Z0-9_]*}/enabled/{enabled:true|false}")
    public Model toggle(@PathVariable String code, @PathVariable boolean enabled) {
        return templates.toggle(code, enabled);
    }
}
