package com.example.reporting.service;

import com.example.reporting.entity.Import;
import com.example.reporting.repository.ImportRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.PrintWriter;
import java.nio.charset.StandardCharsets;
import java.util.*;

@Slf4j
@Service
@RequiredArgsConstructor
public class DataExportService {

    private final ImportRepository importRepository;

    /**
     * Exporte les données d'un import en CSV
     */
    public byte[] exportImportToCsv(UUID importId) throws IOException {
        Import importEntity = importRepository.findById(importId)
                .orElseThrow(() -> new IllegalArgumentException("Import non trouvé"));

        if (importEntity.getData() == null || importEntity.getData().isEmpty()) {
            return new byte[0];
        }

        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        PrintWriter writer = new PrintWriter(baos, true, StandardCharsets.UTF_8);

        // Écrire les en-têtes
        List<String> headers = new ArrayList<>(importEntity.getData().get(0).keySet());
        writer.println(String.join(",", escapeCsvValues(headers)));

        // Écrire les données
        for (Map<String, Object> row : importEntity.getData()) {
            List<String> values = new ArrayList<>();
            for (String header : headers) {
                Object value = row.get(header);
                values.add(value != null ? value.toString() : "");
            }
            writer.println(String.join(",", escapeCsvValues(values)));
        }

        writer.flush();
        return baos.toByteArray();
    }

    /**
     * Exporte plusieurs imports en CSV (un fichier par import)
     */
    public Map<String, byte[]> exportMultipleImportsToCsv(List<UUID> importIds) {
        Map<String, byte[]> exports = new HashMap<>();

        for (UUID importId : importIds) {
            try {
                Import importEntity = importRepository.findById(importId).orElse(null);
                if (importEntity != null) {
                    byte[] csvData = exportImportToCsv(importId);
                    String fileName = importEntity.getFileName()
                        .replaceAll("\\.[^.]+$", "") + "_export.csv";
                    exports.put(fileName, csvData);
                }
            } catch (Exception e) {
                log.error("Erreur lors de l'export de l'import {}: {}", importId, e.getMessage());
            }
        }

        return exports;
    }

    /**
     * Échappe les valeurs CSV (gère les virgules et guillemets)
     */
    private List<String> escapeCsvValues(List<String> values) {
        List<String> escaped = new ArrayList<>();
        for (String value : values) {
            if (value == null) {
                escaped.add("");
            } else if (value.contains(",") || value.contains("\"") || value.contains("\n")) {
                escaped.add("\"" + value.replace("\"", "\"\"") + "\"");
            } else {
                escaped.add(value);
            }
        }
        return escaped;
    }
}
