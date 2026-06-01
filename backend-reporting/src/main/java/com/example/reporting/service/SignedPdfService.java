package com.example.reporting.service;

import com.example.reporting.entity.Template;
import com.example.reporting.entity.Validation;
import com.example.reporting.entity.ValidationAction;
import com.example.reporting.repository.TemplateRepository;
import com.example.reporting.repository.ValidationActionRepository;
import com.itextpdf.io.image.ImageDataFactory;
import com.itextpdf.kernel.geom.Rectangle;
import com.itextpdf.kernel.pdf.PdfDocument;
import com.itextpdf.kernel.pdf.PdfPage;
import com.itextpdf.kernel.pdf.PdfReader;
import com.itextpdf.kernel.pdf.PdfWriter;
import com.itextpdf.kernel.pdf.canvas.PdfCanvas;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.util.Base64;
import java.util.List;
import java.util.Map;

@Slf4j
@Service
@RequiredArgsConstructor
public class SignedPdfService {

    private final ReportGenerationService reportGenerationService;
    private final ValidationActionRepository validationActionRepository;
    private final TemplateRepository templateRepository;

    /**
     * Génère un PDF avec les signatures de tous les validateurs apposées
     * aux positions qu'ils ont choisies lors de la validation.
     */
    public String generateSignedPdf(Validation validation) {
        try {
            // 1. Régénérer le DOCX depuis le template + données, puis convertir en PDF
            com.example.reporting.entity.Report report = validation.getReport();
            Template template = templateRepository.findByName(report.getTemplateName())
                    .orElseThrow(() -> new IllegalArgumentException(
                            "Template non trouvé: " + report.getTemplateName()));

            String docxBase64 = reportGenerationService.generateDOCX(
                    template, report.getGeneratedData() != null ? report.getGeneratedData() : Map.of());
            byte[] pdfBytes = Base64.getDecoder().decode(
                    reportGenerationService.convertDocxToPdf(docxBase64));

            // 2. Récupérer les actions approuvées avec signature
            List<ValidationAction> actions = validationActionRepository
                    .findByValidationOrderByActionDateAsc(validation)
                    .stream()
                    .filter(a -> "approved".equals(a.getAction()) && a.getSignatureImage() != null)
                    .toList();

            if (actions.isEmpty()) {
                return Base64.getEncoder().encodeToString(pdfBytes);
            }

            // 3. Apposer les signatures sur le PDF via iText 8
            ByteArrayOutputStream pdfOut = new ByteArrayOutputStream();
            try (PdfDocument pdfDoc = new PdfDocument(
                    new PdfReader(new ByteArrayInputStream(pdfBytes)),
                    new PdfWriter(pdfOut))) {

                int totalPages = pdfDoc.getNumberOfPages();

                for (ValidationAction action : actions) {
                    // Supprimer le préfixe data URL si présent : "data:image/png;base64,..."
                    String sigImage = action.getSignatureImage();
                    if (sigImage.contains(",")) {
                        sigImage = sigImage.substring(sigImage.indexOf(',') + 1);
                    }
                    byte[] sigBytes = Base64.getDecoder().decode(sigImage);
                    com.itextpdf.io.image.ImageData imgData = ImageDataFactory.create(sigBytes);

                    Map<String, Object> pos = action.getSignaturePosition();
                    int pageNum = totalPages; // par défaut : dernière page
                    double xFrac  = 0.60;
                    double yFrac  = 0.08;
                    double wFrac  = 0.15;

                    if (pos != null) {
                        pageNum = ((Number) pos.getOrDefault("page", totalPages)).intValue();
                        xFrac   = ((Number) pos.getOrDefault("x", 0.60)).doubleValue();
                        yFrac   = ((Number) pos.getOrDefault("y", 0.08)).doubleValue();
                        wFrac   = ((Number) pos.getOrDefault("width", 0.15)).doubleValue();
                    }
                    pageNum = Math.min(Math.max(pageNum, 1), totalPages);

                    PdfPage page = pdfDoc.getPage(pageNum);
                    Rectangle pageSize = page.getPageSize();
                    float pageW = pageSize.getWidth();
                    float pageH = pageSize.getHeight();

                    float sigW = (float) (pageW * wFrac);
                    float ratio = imgData.getHeight() / imgData.getWidth();
                    float sigH = sigW * ratio;
                    float x = (float) (pageW * xFrac);
                    float y = (float) (pageH * yFrac); // iText: y depuis le bas de la page

                    PdfCanvas canvas = new PdfCanvas(page);
                    // addImageWithTransformationMatrix(data, a, b, c, d, e, f)
                    // a=width, d=height, e=x, f=y (b,c=0 = no shear/rotation)
                    canvas.addImageWithTransformationMatrix(imgData, sigW, 0, 0, sigH, x, y);
                    canvas.release();

                    log.debug("Signature de '{}' apposée page {} à ({}, {})",
                            action.getValidatorName(), pageNum, x, y);
                }
            }

            return Base64.getEncoder().encodeToString(pdfOut.toByteArray());

        } catch (Exception e) {
            log.error("Erreur génération PDF signé: {}", e.getMessage(), e);
            throw new RuntimeException("Erreur lors de la génération du PDF signé: " + e.getMessage(), e);
        }
    }
}
