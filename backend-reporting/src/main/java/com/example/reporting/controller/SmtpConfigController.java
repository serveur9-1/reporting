package com.example.reporting.controller;

import com.example.reporting.entity.SmtpConfig;
import com.example.reporting.repository.SmtpConfigRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/config/smtp")
@RequiredArgsConstructor
public class SmtpConfigController {

    private final SmtpConfigRepository repository;

    @GetMapping
    @PreAuthorize("hasAuthority('config:write') or hasRole('ADMIN')")
    public ResponseEntity<Map<String, Object>> getSmtpConfig() {
        SmtpConfig cfg = repository.findById("default").orElse(new SmtpConfig());
        // Mask password in response
        return ResponseEntity.ok(Map.of(
            "host",       cfg.getHost() != null ? cfg.getHost() : "",
            "port",       cfg.getPort() != null ? cfg.getPort() : 587,
            "username",   cfg.getUsername() != null ? cfg.getUsername() : "",
            "hasPassword", cfg.getPasswordEnc() != null && !cfg.getPasswordEnc().isBlank(),
            "fromEmail",  cfg.getFromEmail() != null ? cfg.getFromEmail() : "",
            "fromName",   cfg.getFromName() != null ? cfg.getFromName() : "",
            "enableTls",  cfg.getEnableTls() != null ? cfg.getEnableTls() : true,
            "enableSsl",  cfg.getEnableSsl() != null ? cfg.getEnableSsl() : false,
            "enabled",    cfg.getEnabled() != null ? cfg.getEnabled() : false
        ));
    }

    @PostMapping
    @PreAuthorize("hasAuthority('config:write') or hasRole('ADMIN')")
    public ResponseEntity<Map<String, Object>> saveSmtpConfig(@RequestBody Map<String, Object> body) {
        SmtpConfig cfg = repository.findById("default").orElse(new SmtpConfig());
        cfg.setId("default");

        if (body.containsKey("host"))      cfg.setHost(str(body.get("host")));
        if (body.containsKey("port"))      cfg.setPort(toInt(body.get("port"), 587));
        if (body.containsKey("username"))  cfg.setUsername(str(body.get("username")));
        if (body.containsKey("password") && !str(body.get("password")).isBlank())
            cfg.setPasswordEnc(str(body.get("password"))); // store as-is; encrypt in production
        if (body.containsKey("fromEmail")) cfg.setFromEmail(str(body.get("fromEmail")));
        if (body.containsKey("fromName"))  cfg.setFromName(str(body.get("fromName")));
        if (body.containsKey("enableTls")) cfg.setEnableTls(toBool(body.get("enableTls")));
        if (body.containsKey("enableSsl")) cfg.setEnableSsl(toBool(body.get("enableSsl")));
        if (body.containsKey("enabled"))   cfg.setEnabled(toBool(body.get("enabled")));

        repository.save(cfg);
        return ResponseEntity.ok(Map.of("success", true, "message", "Configuration SMTP sauvegardée"));
    }

    private String str(Object o) { return o != null ? o.toString() : ""; }
    private int toInt(Object o, int def) {
        try { return Integer.parseInt(o.toString()); } catch (Exception e) { return def; }
    }
    private boolean toBool(Object o) {
        if (o instanceof Boolean b) return b;
        return "true".equalsIgnoreCase(str(o));
    }
}
