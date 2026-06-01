package com.example.reporting.service;

import com.example.reporting.entity.Report;
import com.example.reporting.repository.ReportRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.time.LocalDate;
import java.util.Base64;
import java.util.List;
import java.util.UUID;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

@Slf4j
@Service
@RequiredArgsConstructor
public class BatchExportService {

    private final ReportRepository reportRepository;

    /**
     * Exporte plusieurs rapports dans un fichier ZIP
     */
    public String exportReportsAsZip(List<UUID> reportIds, String format) {
        List<Report> reports;
        if (reportIds != null && !reportIds.isEmpty()) {
            reports = reportRepository.findAllById(reportIds);
        } else {
            reports = reportRepository.findAll();
        }

        try (ByteArrayOutputStream baos = new ByteArrayOutputStream();
             ZipOutputStream zos = new ZipOutputStream(baos)) {

            for (Report report : reports) {
                String fileData = report.getFileData();
                if (fileData == null || fileData.isEmpty()) {
                    continue;
                }

                // Décoder le fichier depuis base64
                byte[] fileBytes = Base64.getDecoder().decode(fileData);
                
                // Déterminer l'extension
                String extension = report.getFormat() != null ? report.getFormat() : format;
                if (!extension.startsWith(".")) {
                    extension = "." + extension;
                }

                // Ajouter au ZIP
                String fileName = "Rapport_" + report.getId() + extension;
                ZipEntry entry = new ZipEntry(fileName);
                entry.setSize(fileBytes.length);
                zos.putNextEntry(entry);
                zos.write(fileBytes);
                zos.closeEntry();
            }

            zos.finish();
            byte[] zipBytes = baos.toByteArray();
            
            return Base64.getEncoder().encodeToString(zipBytes);
        } catch (IOException e) {
            log.error("Erreur lors de la création du ZIP: {}", e.getMessage());
            throw new RuntimeException("Erreur lors de la création du ZIP", e);
        }
    }

    /**
     * Génère le nom de fichier pour l'export batch
     */
    public String generateBatchFileName() {
        return "rapports_batch_" + LocalDate.now() + ".zip";
    }
}
