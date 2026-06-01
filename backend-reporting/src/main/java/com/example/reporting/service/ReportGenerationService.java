package com.example.reporting.service;

import com.example.reporting.entity.Report;
import com.example.reporting.entity.Template;
import com.example.reporting.entity.User;
import com.example.reporting.repository.ReportRepository;
import com.example.reporting.repository.TemplateRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.apache.poi.xwpf.usermodel.*;
import org.springframework.stereotype.Service;

import java.io.*;
import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class ReportGenerationService {

    private final TemplateService templateService;
    private final CalculationService calculationService;
    private final TemplateRepository templateRepository;
    private final ReportRepository reportRepository;
    private final TemplateCompletionService completionService;

    public Report generateReport(String templateName, Map<String, Object> data, String format, User user) {
        Template template = templateRepository.findByName(templateName)
                .orElseThrow(() -> new IllegalArgumentException("Template non trouvé: " + templateName));

        TemplateCompletionService.CompletionResult completion =
            completionService.calculateCompletion(templateName);

        if (!completion.isComplete()) {
            throw new IllegalStateException(
                String.format("Le template n'est pas complètement configuré (%.1f%%). Placeholders manquants: %s",
                    completion.getCompletionRate(),
                    String.join(", ", completion.getUnfilledPlaceholders()))
            );
        }

        Map<String, Object> calculationResults = calculationService.executeTemplateCalculations(templateName, data);
        data.putAll(calculationResults);

        // Generate DOCX from the original uploaded template file
        String docxBase64 = generateDOCX(template, data);

        String fileData;
        if ("pdf".equalsIgnoreCase(format)) {
            fileData = convertDocxToPdf(docxBase64);
        } else {
            fileData = docxBase64;
        }

        Report report = new Report();
        report.setTemplateName(templateName);
        report.setGeneratedData(data);
        report.setFileData(fileData);
        report.setFormat(format.toLowerCase());
        report.setStatus("generated");
        report.setGeneratedBy(user);
        report.setGeneratedAt(LocalDateTime.now());

        return reportRepository.save(report);
    }

    /**
     * Génère un DOCX en ouvrant le fichier template original et en remplaçant les placeholders
     */
    public String generateDOCX(Template template, Map<String, Object> data) {
        // Try to load from original file
        if (template.getFilePath() != null && !template.getFilePath().isEmpty()) {
            File templateFile = new File(template.getFilePath());
            if (!templateFile.exists()) {
                // Try relative path from working directory
                templateFile = new File(System.getProperty("user.dir"), template.getFilePath());
            }
            if (templateFile.exists()) {
                try (XWPFDocument doc = new XWPFDocument(new FileInputStream(templateFile))) {
                    replaceAllPlaceholders(doc, data);
                    applyOrientation(doc, template.getOrientation());
                    ByteArrayOutputStream out = new ByteArrayOutputStream();
                    doc.write(out);
                    return Base64.getEncoder().encodeToString(out.toByteArray());
                } catch (Exception e) {
                    log.warn("Impossible de charger le template depuis '{}', fallback HTML: {}", template.getFilePath(), e.getMessage());
                }
            } else {
                log.warn("Fichier template introuvable: {}", template.getFilePath());
            }
        }
        // Fallback: generate from HTML fileData
        return generateDOCXFromHtml(templateService.fillTemplate(template.getName(), data));
    }

    /**
     * Remplace tous les {{placeholders}} dans le document DOCX
     */
    private void replaceAllPlaceholders(XWPFDocument doc, Map<String, Object> data) {
        // Paragraphs in body
        for (XWPFParagraph para : doc.getParagraphs()) {
            replacePlaceholders(para, data);
        }
        // Paragraphs inside tables
        for (XWPFTable table : doc.getTables()) {
            for (XWPFTableRow row : table.getRows()) {
                for (XWPFTableCell cell : row.getTableCells()) {
                    for (XWPFParagraph para : cell.getParagraphs()) {
                        replacePlaceholders(para, data);
                    }
                }
            }
        }
        // Headers and footers
        for (XWPFHeader header : doc.getHeaderList()) {
            for (XWPFParagraph para : header.getParagraphs()) {
                replacePlaceholders(para, data);
            }
        }
        for (XWPFFooter footer : doc.getFooterList()) {
            for (XWPFParagraph para : footer.getParagraphs()) {
                replacePlaceholders(para, data);
            }
        }
    }

    /**
     * Remplace les placeholders dans un paragraphe POI.
     * Essaie d'abord le remplacement run-par-run pour préserver les styles (gras, italique, couleur…).
     * Si un placeholder est découpé sur plusieurs runs (cas rare), repasse sur la fusion complète.
     */
    private void replacePlaceholders(XWPFParagraph para, Map<String, Object> data) {
        List<XWPFRun> runs = para.getRuns();
        if (runs.isEmpty()) return;

        // Quick check: does the paragraph contain any placeholder?
        String fullText = runs.stream()
                .map(r -> r.getText(0) != null ? r.getText(0) : "")
                .collect(Collectors.joining());
        if (!fullText.contains("{{")) return;

        // --- Pass 1: per-run replacement (preserves run formatting) ---
        for (XWPFRun run : runs) {
            String text = run.getText(0);
            if (text == null || !text.contains("{{")) continue;
            String newRunText = text;
            for (Map.Entry<String, Object> entry : data.entrySet()) {
                String ph = "{{" + entry.getKey() + "}}";
                String val = entry.getValue() != null ? String.valueOf(entry.getValue()) : "";
                newRunText = newRunText.replace(ph, val);
            }
            if (!newRunText.equals(text)) {
                run.setText(newRunText, 0);
            }
        }

        // --- Pass 2: merge-fallback for placeholders split across runs ---
        String remaining = runs.stream()
                .map(r -> r.getText(0) != null ? r.getText(0) : "")
                .collect(Collectors.joining());
        if (!remaining.contains("{{")) return; // pass 1 resolved everything

        String merged = remaining;
        for (Map.Entry<String, Object> entry : data.entrySet()) {
            String ph = "{{" + entry.getKey() + "}}";
            String val = entry.getValue() != null ? String.valueOf(entry.getValue()) : "";
            merged = merged.replace(ph, val);
        }
        if (remaining.equals(merged)) return;

        runs.get(0).setText(merged, 0);
        for (int i = 1; i < runs.size(); i++) {
            runs.get(i).setText("", 0);
        }
    }

    /**
     * Fallback: génère un DOCX minimal depuis le contenu HTML d'un template
     */
    private String generateDOCXFromHtml(String htmlContent) {
        try {
            XWPFDocument document = new XWPFDocument();
            // Extract paragraphs from HTML block elements
            java.util.regex.Pattern pattern = java.util.regex.Pattern.compile(
                    "<(?:p|h[1-6]|li|td|th)[^>]*>(.*?)</(?:p|h[1-6]|li|td|th)>",
                    java.util.regex.Pattern.CASE_INSENSITIVE | java.util.regex.Pattern.DOTALL);
            java.util.regex.Matcher matcher = pattern.matcher(htmlContent);
            boolean found = false;
            while (matcher.find()) {
                String text = matcher.group(1).replaceAll("<[^>]+>", "").trim();
                if (text.isEmpty()) continue;
                XWPFParagraph para = document.createParagraph();
                para.createRun().setText(text);
                found = true;
            }
            // Fallback: strip all tags
            if (!found) {
                String plain = htmlContent.replaceAll("<[^>]+>", "").trim();
                if (!plain.isEmpty()) {
                    document.createParagraph().createRun().setText(plain);
                }
            }
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            document.write(out);
            document.close();
            return Base64.getEncoder().encodeToString(out.toByteArray());
        } catch (IOException e) {
            log.error("Erreur génération DOCX fallback: {}", e.getMessage());
            throw new RuntimeException("Erreur génération DOCX", e);
        }
    }

    /**
     * Applique l'orientation de page (portrait/paysage) au document DOCX.
     * Modifie la section principale du document via les API OpenXML.
     */
    private void applyOrientation(XWPFDocument doc, String orientation) {
        try {
            org.openxmlformats.schemas.wordprocessingml.x2006.main.CTBody body =
                    doc.getDocument().getBody();
            org.openxmlformats.schemas.wordprocessingml.x2006.main.CTSectPr sectPr =
                    body.isSetSectPr() ? body.getSectPr() : body.addNewSectPr();
            org.openxmlformats.schemas.wordprocessingml.x2006.main.CTPageSz pageSize =
                    sectPr.isSetPgSz() ? sectPr.getPgSz() : sectPr.addNewPgSz();

            if ("landscape".equalsIgnoreCase(orientation)) {
                pageSize.setOrient(
                        org.openxmlformats.schemas.wordprocessingml.x2006.main.STPageOrientation.LANDSCAPE);
                pageSize.setW(java.math.BigInteger.valueOf(16838)); // A4 landscape width (twips)
                pageSize.setH(java.math.BigInteger.valueOf(11906)); // A4 landscape height (twips)
            } else {
                pageSize.setOrient(
                        org.openxmlformats.schemas.wordprocessingml.x2006.main.STPageOrientation.PORTRAIT);
                pageSize.setW(java.math.BigInteger.valueOf(11906)); // A4 portrait width (twips)
                pageSize.setH(java.math.BigInteger.valueOf(16838)); // A4 portrait height (twips)
            }
        } catch (Exception e) {
            log.warn("Impossible d'appliquer l'orientation '{}': {}", orientation, e.getMessage());
        }
    }

    /**
     * Convertit un DOCX (base64) en PDF (base64) en préservant les mises en forme
     * (gras, italique, taille, couleur, tableaux, orientation) via POI + iText 8.
     */
    public String convertDocxToPdf(String docxBase64) {
        try {
            byte[] docxBytes = Base64.getDecoder().decode(docxBase64);
            ByteArrayOutputStream pdfOut = new ByteArrayOutputStream();

            try (XWPFDocument xwpf = new XWPFDocument(new ByteArrayInputStream(docxBytes))) {
                // Detect page orientation from DOCX section properties
                boolean isLandscape = false;
                org.openxmlformats.schemas.wordprocessingml.x2006.main.CTBody ctBody =
                        xwpf.getDocument().getBody();
                if (ctBody.isSetSectPr() && ctBody.getSectPr().isSetPgSz()) {
                    var pgSz = ctBody.getSectPr().getPgSz();
                    // Check explicit orient attribute
                    org.openxmlformats.schemas.wordprocessingml.x2006.main.STPageOrientation.Enum orient =
                            pgSz.getOrient();
                    if (org.openxmlformats.schemas.wordprocessingml.x2006.main.STPageOrientation.LANDSCAPE
                            .equals(orient)) {
                        isLandscape = true;
                    } else {
                        // Fallback: width > height in twips means landscape
                        try {
                            Object w = pgSz.getW(), h = pgSz.getH();
                            if (w != null && h != null) {
                                float pw = Float.parseFloat(w.toString());
                                float ph = Float.parseFloat(h.toString());
                                if (pw > ph) isLandscape = true;
                            }
                        } catch (Exception ignored) {}
                    }
                }

                com.itextpdf.kernel.geom.PageSize pageSize =
                        isLandscape ? com.itextpdf.kernel.geom.PageSize.A4.rotate()
                                    : com.itextpdf.kernel.geom.PageSize.A4;

                com.itextpdf.kernel.pdf.PdfWriter pdfWriter =
                        new com.itextpdf.kernel.pdf.PdfWriter(pdfOut);
                com.itextpdf.kernel.pdf.PdfDocument pdfDoc =
                        new com.itextpdf.kernel.pdf.PdfDocument(pdfWriter);
                com.itextpdf.layout.Document doc =
                        new com.itextpdf.layout.Document(pdfDoc, pageSize);

                // Read DOCX page margins (twips → pts, 1pt = 20 twips), default 36pt
                float mTop = 36, mRight = 36, mBottom = 36, mLeft = 36;
                try {
                    if (ctBody.isSetSectPr() && ctBody.getSectPr().isSetPgMar()) {
                        var pgMar = ctBody.getSectPr().getPgMar();
                        Object t = pgMar.getTop(), r = pgMar.getRight(),
                               b = pgMar.getBottom(), l = pgMar.getLeft();
                        if (t != null) mTop    = Float.parseFloat(t.toString()) / 20f;
                        if (r != null) mRight  = Float.parseFloat(r.toString()) / 20f;
                        if (b != null) mBottom = Float.parseFloat(b.toString()) / 20f;
                        if (l != null) mLeft   = Float.parseFloat(l.toString()) / 20f;
                        // Clamp to sensible range [18pt, 72pt]
                        mTop    = Math.max(18f, Math.min(mTop,    72f));
                        mRight  = Math.max(18f, Math.min(mRight,  72f));
                        mBottom = Math.max(18f, Math.min(mBottom, 72f));
                        mLeft   = Math.max(18f, Math.min(mLeft,   72f));
                    }
                } catch (Exception ignored) {}
                doc.setMargins(mTop, mRight, mBottom, mLeft);

                // Font cache: shared across all paragraphs/tables, keyed by "Family|bold|italic"
                Map<String, com.itextpdf.kernel.font.PdfFont> fontCache = new HashMap<>();

                // Read document default font family and size from DOCX styles XML (w:docDefaults)
                String docDefaultFont = "Times New Roman";
                float docDefaultSize  = 9f;
                try {
                    // Access styles.xml via OOXML package parts (works regardless of POI version)
                    org.apache.poi.openxml4j.opc.OPCPackage pkg = xwpf.getPackage();
                    for (org.apache.poi.openxml4j.opc.PackagePart part : pkg.getParts()) {
                        String pn = part.getPartName().getName();
                        if (pn.endsWith("/styles.xml") || pn.equals("/word/styles.xml")) {
                            String stylesXml;
                            try (java.io.InputStream is = part.getInputStream()) {
                                stylesXml = new String(is.readAllBytes(), java.nio.charset.StandardCharsets.UTF_8);
                            }
                            // Extract default font family from w:docDefaults > rPrDefault
                            java.util.regex.Matcher mFont = java.util.regex.Pattern.compile(
                                    "<w:docDefaults>.*?<w:rFonts[^>]*w:ascii=\"([^\"]+)\"",
                                    java.util.regex.Pattern.DOTALL).matcher(stylesXml);
                            if (mFont.find()) docDefaultFont = mFont.group(1);
                            // Extract default font size (half-pts → pts)
                            java.util.regex.Matcher mSz = java.util.regex.Pattern.compile(
                                    "<w:docDefaults>.*?<w:sz w:val=\"(\\d+)\"",
                                    java.util.regex.Pattern.DOTALL).matcher(stylesXml);
                            if (mSz.find()) docDefaultSize = Integer.parseInt(mSz.group(1)) / 2f;
                            break;
                        }
                    }
                } catch (Exception ignored) {}
                final String finalDocDefaultFont = docDefaultFont;
                final float  finalDocDefaultSize = docDefaultSize;

                final float finalPageW = pageSize.getWidth();
                final float finalPageH = pageSize.getHeight();
                final float finalMTop = mTop, finalMRight = mRight;

                // Process body elements in document order (paragraphs + tables)
                for (IBodyElement element : xwpf.getBodyElements()) {
                    if (element instanceof XWPFParagraph) {
                        doc.add(buildPdfParagraph((XWPFParagraph) element,
                                fontCache, finalDocDefaultFont, finalDocDefaultSize));
                    } else if (element instanceof XWPFTable) {
                        XWPFTable xwpfTable = (XWPFTable) element;
                        com.itextpdf.layout.element.Table pdfTable =
                                buildPdfTable(xwpfTable, fontCache, finalDocDefaultFont, finalDocDefaultSize);

                        // Check for floating table (tblpPr = absolute/wrapped positioning)
                        boolean isFloating = false;
                        try {
                            var tblPr = xwpfTable.getCTTbl().getTblPr();
                            isFloating = tblPr != null && tblPr.isSetTblpPr();
                            if (isFloating) {
                                // Compute table width in pt from tblGrid
                                float tblWidthPt = 0f;
                                var tg = xwpfTable.getCTTbl().getTblGrid();
                                if (tg != null) {
                                    for (int ci = 0; ci < tg.sizeOfGridColArray(); ci++) {
                                        Object ww = tg.getGridColArray(ci).getW();
                                        if (ww != null) tblWidthPt += Float.parseFloat(ww.toString()) / 20f;
                                    }
                                }
                                if (tblWidthPt <= 0) tblWidthPt = 243f; // fallback

                                // Parse tblpPr XML for tblpY, vertAnchor, horzAnchor, tblpXSpec
                                String tblpXml = tblPr.getTblpPr().xmlText();
                                float yFromTop = 15f; // default 300 twips / 20
                                try {
                                    Object ty = tblPr.getTblpPr().getTblpY();
                                    if (ty != null) yFromTop = Float.parseFloat(ty.toString()) / 20f;
                                } catch (Exception ignored) {}

                                // Read tblpX for explicit x offset (horzAnchor="page" or "margin")
                                float xFromLeft = -1f; // -1 = not set
                                try {
                                    Object tx = tblPr.getTblpPr().getTblpX();
                                    if (tx != null) xFromLeft = Float.parseFloat(tx.toString()) / 20f;
                                } catch (Exception ignored) {}

                                // vertAnchor: "page" = y from page top; "margin"/"text" = y from content top
                                java.util.regex.Matcher vaM = java.util.regex.Pattern.compile(
                                        "w:vertAnchor=\"([^\"]+)\"").matcher(tblpXml);
                                boolean vertAnchorPage = vaM.find() && "page".equals(vaM.group(1));

                                // horzAnchor + tblpXSpec: determine x position
                                java.util.regex.Matcher haM = java.util.regex.Pattern.compile(
                                        "w:horzAnchor=\"([^\"]+)\"").matcher(tblpXml);
                                String horzAnchor = haM.find() ? haM.group(1) : "margin";
                                java.util.regex.Matcher xsM = java.util.regex.Pattern.compile(
                                        "w:tblpXSpec=\"([^\"]+)\"").matcher(tblpXml);
                                String tblpXSpec = xsM.find() ? xsM.group(1) : "";

                                // Compute height from actual DOCX row heights (trHeight val in twips)
                                float estimatedH = 0f;
                                for (XWPFTableRow tr : xwpfTable.getRows()) {
                                    int rowTwips = tr.getHeight();
                                    estimatedH += rowTwips > 0 ? rowTwips / 20f : 22f;
                                }
                                estimatedH += 2f; // small buffer

                                // y from bottom of page
                                float yPos = vertAnchorPage
                                        ? finalPageH - yFromTop - estimatedH
                                        : finalPageH - finalMTop - yFromTop - estimatedH;

                                // x position
                                float xPos;
                                if ("right".equals(tblpXSpec)) {
                                    // right-aligned to the anchor (margin or page)
                                    float rightEdge = "page".equals(horzAnchor)
                                            ? finalPageW : finalPageW - finalMRight;
                                    xPos = rightEdge - tblWidthPt;
                                } else if ("left".equals(tblpXSpec)) {
                                    xPos = "page".equals(horzAnchor) ? 0 : finalMRight;
                                } else if (xFromLeft >= 0) {
                                    xPos = "page".equals(horzAnchor)
                                            ? xFromLeft : finalMRight + xFromLeft;
                                } else {
                                    xPos = finalPageW - finalMRight - tblWidthPt; // fallback right
                                }

                                pdfTable.setFixedPosition(xPos, Math.max(0, yPos), tblWidthPt);
                            }
                        } catch (Exception ignored) {}

                        doc.add(pdfTable);
                    }
                }
                doc.close();
            }

            return Base64.getEncoder().encodeToString(pdfOut.toByteArray());
        } catch (Exception e) {
            log.error("Erreur conversion DOCX→PDF: {}", e.getMessage(), e);
            throw new RuntimeException("Erreur lors de la génération PDF: " + e.getMessage(), e);
        }
    }

    private com.itextpdf.layout.element.Paragraph buildPdfParagraph(
            XWPFParagraph para,
            Map<String, com.itextpdf.kernel.font.PdfFont> fontCache,
            String docDefaultFont,
            float docDefaultSize) {

        com.itextpdf.layout.element.Paragraph pdfPara =
                new com.itextpdf.layout.element.Paragraph();
        // Lire l'espacement DOCX (en twips : 1pt = 20 twips)
        int spacingAfter = para.getSpacingAfter();
        int spacingBefore = para.getSpacingBefore();
        // Cap at 6pt to prevent DOCX large spacing values from pushing content off-page
        pdfPara.setMarginBottom(spacingAfter > 0 ? Math.min(spacingAfter / 20f, 6f) : 1f)
               .setMarginTop(spacingBefore > 0 ? Math.min(spacingBefore / 20f, 6f) : 0f)
               .setMultipliedLeading(1.1f);

        // Paragraph alignment
        if (para.getAlignment() != null) {
            pdfPara.setTextAlignment(switch (para.getAlignment()) {
                case CENTER -> com.itextpdf.layout.properties.TextAlignment.CENTER;
                case RIGHT  -> com.itextpdf.layout.properties.TextAlignment.RIGHT;
                case BOTH   -> com.itextpdf.layout.properties.TextAlignment.JUSTIFIED;
                default     -> com.itextpdf.layout.properties.TextAlignment.LEFT;
            });
        }

        // Heading style detection → larger bold text
        String style = para.getStyle();
        float defaultFontSize = docDefaultSize;
        if (style != null && (style.toLowerCase().startsWith("heading")
                || style.toLowerCase().startsWith("titre"))) {
            try {
                char lvl = style.charAt(style.length() - 1);
                defaultFontSize = switch (lvl) {
                    case '1' -> 16f;
                    case '2' -> 13f;
                    case '3' -> 11f;
                    default  -> 10f;
                };
            } catch (Exception ignored) { defaultFontSize = 10f; }
            pdfPara.setFont(resolveFontForFamily(docDefaultFont, true, false, fontCache))
                   .setMarginTop(4f).setMarginBottom(2f);
        }

        // Add runs
        boolean hasContent = false;
        for (XWPFRun run : para.getRuns()) {
            String text = run.getText(0);
            if (text == null || text.isEmpty()) continue;
            hasContent = true;

            com.itextpdf.layout.element.Text t = new com.itextpdf.layout.element.Text(text);

            // Resolve font from run's own family, bold, italic; fallback to docDefault
            t.setFont(resolveRunFont(run, fontCache, docDefaultFont));

            // Font size: from run → fallback to document default
            Double fs = run.getFontSizeAsDouble();
            t.setFontSize(fs != null && fs > 0 ? fs.floatValue() : defaultFontSize);

            // Color
            String color = run.getColor();
            if (color != null && color.length() == 6 && !"000000".equalsIgnoreCase(color)
                    && !"auto".equalsIgnoreCase(color)) {
                try {
                    int r = Integer.parseInt(color.substring(0, 2), 16);
                    int g = Integer.parseInt(color.substring(2, 4), 16);
                    int b = Integer.parseInt(color.substring(4, 6), 16);
                    t.setFontColor(new com.itextpdf.kernel.colors.DeviceRgb(r, g, b));
                } catch (Exception ignored) {}
            }

            pdfPara.add(t);
        }

        // Empty paragraph → preserve vertical rhythm using the paragraph's natural font size
        // and the spacingAfter already computed above (do NOT override marginBottom to 0)
        if (!hasContent) {
            pdfPara.add(new com.itextpdf.layout.element.Text("\u00A0")); // non-breaking space
            pdfPara.setFontSize(defaultFontSize); // use paragraph's own font size for correct line height
            if (spacingAfter <= 0) pdfPara.setMarginBottom(0f); // only suppress if truly no spacing
        }

        return pdfPara;
    }

    private com.itextpdf.layout.element.Table buildPdfTable(
            XWPFTable xwpfTable,
            Map<String, com.itextpdf.kernel.font.PdfFont> fontCache,
            String docDefaultFont,
            float docDefaultSize) {

        List<XWPFTableRow> rows = xwpfTable.getRows();
        if (rows.isEmpty()) return new com.itextpdf.layout.element.Table(1);

        // 1. Lire les largeurs réelles depuis tblGrid pour des colonnes proportionnelles
        org.openxmlformats.schemas.wordprocessingml.x2006.main.CTTblGrid tblGrid =
                xwpfTable.getCTTbl().getTblGrid();
        int numGridCols;
        float[] colPct;
        if (tblGrid != null && tblGrid.sizeOfGridColArray() > 0) {
            numGridCols = tblGrid.sizeOfGridColArray();
            float total = 0;
            float[] raw = new float[numGridCols];
            for (int i = 0; i < numGridCols; i++) {
                Object wObj = tblGrid.getGridColArray(i).getW();
                raw[i] = wObj != null ? Float.parseFloat(wObj.toString()) : 0f;
                total += raw[i];
            }
            colPct = new float[numGridCols];
            for (int i = 0; i < numGridCols; i++) {
                colPct[i] = total > 0 ? (raw[i] / total) * 100f : 100f / numGridCols;
            }
        } else {
            numGridCols = rows.stream().mapToInt(r -> r.getTableCells().size()).max().orElse(1);
            colPct = new float[numGridCols];
            Arrays.fill(colPct, 100f / numGridCols);
        }

        // 2. Pré-scan pour détecter les vMerge (rowspan)
        //    occupied[r][c] = true si cette case est couverte par une cellule précédente
        boolean[][] occupied = new boolean[rows.size()][numGridCols];
        int[][] rowspanMap = new int[rows.size()][numGridCols];
        for (int[] arr : rowspanMap) Arrays.fill(arr, 1);

        for (int r = 0; r < rows.size(); r++) {
            int gridC = 0;
            for (XWPFTableCell xCell : rows.get(r).getTableCells()) {
                while (gridC < numGridCols && occupied[r][gridC]) gridC++;
                if (gridC >= numGridCols) break;
                int colspan = getCellColspan(xCell);
                if (isCellVMergeRestart(xCell)) {
                    int span = 1;
                    for (int r2 = r + 1; r2 < rows.size(); r2++) {
                        XWPFTableCell c2 = getCellAtGridColInRow(rows.get(r2), gridC);
                        if (c2 != null && isCellVMergeContinue(c2)) {
                            span++;
                            for (int dc = 0; dc < colspan && (gridC + dc) < numGridCols; dc++)
                                occupied[r2][gridC + dc] = true;
                        } else break;
                    }
                    rowspanMap[r][gridC] = span;
                } else if (isCellVMergeContinue(xCell)) {
                    for (int dc = 0; dc < colspan && (gridC + dc) < numGridCols; dc++)
                        occupied[r][gridC + dc] = true;
                }
                gridC += colspan;
            }
        }

        // 3. Build iText table — use cell-level borders from DOCX (tcBorders)
        com.itextpdf.layout.element.Table table =
                new com.itextpdf.layout.element.Table(
                        com.itextpdf.layout.properties.UnitValue.createPercentArray(colPct))
                .useAllAvailableWidth()
                .setMarginTop(1f).setMarginBottom(1f);

        int totalRows = rows.size();
        for (int r = 0; r < totalRows; r++) {
            int gridC = 0;
            for (XWPFTableCell xCell : rows.get(r).getTableCells()) {
                while (gridC < numGridCols && occupied[r][gridC]) gridC++;
                if (gridC >= numGridCols) break;
                if (isCellVMergeContinue(xCell)) { gridC += getCellColspan(xCell); continue; }

                int colspan = getCellColspan(xCell);
                int rowspan = Math.max(1, rowspanMap[r][gridC]);
                com.itextpdf.layout.element.Cell cell =
                        new com.itextpdf.layout.element.Cell(rowspan, colspan).setPadding(2f);

                // Read cell-level borders directly from DOCX XML (most accurate)
                applyCellBorders(cell, xCell);
                applyCellBgColor(cell, xCell);
                applyCellVAlign(cell, xCell);
                for (XWPFParagraph cp : xCell.getParagraphs())
                    cell.add(buildPdfParagraph(cp, fontCache, docDefaultFont, docDefaultSize));
                table.addCell(cell);
                gridC += colspan;
            }
        }
        return table;
    }

    /**
     * Apply cell borders by reading the DOCX tcBorders XML directly.
     * val="nil" or val="none" → NO_BORDER; val="single" → SolidBorder.
     * Width: sz attribute / 8 (DOCX sz is in 1/8 pt units).
     */
    private void applyCellBorders(com.itextpdf.layout.element.Cell cell, XWPFTableCell xCell) {
        try {
            String xml = xCell.getCTTc().xmlText();
            // Parse each border side: top, bottom, left, right
            cell.setBorderTop(parseCellBorder(xml, "top"));
            cell.setBorderBottom(parseCellBorder(xml, "bottom"));
            cell.setBorderLeft(parseCellBorder(xml, "left"));
            cell.setBorderRight(parseCellBorder(xml, "right"));
        } catch (Exception e) {
            // Fallback: thin black border on all sides
            com.itextpdf.layout.borders.Border thin =
                    new com.itextpdf.layout.borders.SolidBorder(
                            com.itextpdf.kernel.colors.ColorConstants.BLACK, 0.5f);
            cell.setBorder(thin);
        }
    }

    private com.itextpdf.layout.borders.Border parseCellBorder(String cellXml, String side) {
        // Extract <w:top ...>, <w:bottom ...>, etc. from tcBorders section
        java.util.regex.Pattern p = java.util.regex.Pattern.compile(
                "<w:tcBorders>(.*?)</w:tcBorders>",
                java.util.regex.Pattern.DOTALL);
        java.util.regex.Matcher m = p.matcher(cellXml);
        if (!m.find()) return com.itextpdf.layout.borders.Border.NO_BORDER; // no tcBorders = no border

        String bordersXml = m.group(1);
        java.util.regex.Pattern sidePat = java.util.regex.Pattern.compile(
                "<w:" + side + "\\s([^/]*)/>");
        java.util.regex.Matcher sm = sidePat.matcher(bordersXml);
        if (!sm.find()) return com.itextpdf.layout.borders.Border.NO_BORDER; // side not specified

        String attrs = sm.group(1);
        // Check val="nil" or val="none"
        java.util.regex.Matcher valM = java.util.regex.Pattern.compile(
                "w:val=\"([^\"]+)\"").matcher(attrs);
        if (valM.find()) {
            String val = valM.group(1);
            if ("nil".equals(val) || "none".equals(val))
                return com.itextpdf.layout.borders.Border.NO_BORDER;
        }
        // Parse width: sz / 8
        float width = 0.5f;
        java.util.regex.Matcher szM = java.util.regex.Pattern.compile(
                "w:sz=\"(\\d+)\"").matcher(attrs);
        if (szM.find()) width = Math.max(0.25f, Integer.parseInt(szM.group(1)) / 8f);
        // Parse color
        com.itextpdf.kernel.colors.Color color = com.itextpdf.kernel.colors.ColorConstants.BLACK;
        java.util.regex.Matcher colorM = java.util.regex.Pattern.compile(
                "w:color=\"([^\"]+)\"").matcher(attrs);
        if (colorM.find() && !"auto".equals(colorM.group(1)))
            color = parseBorderColor(colorM.group(1));
        return new com.itextpdf.layout.borders.SolidBorder(color, width);
    }

    /**
     * Resolve the PdfFont for a given run: reads its font family, bold and italic flags.
     * Falls back to docDefaultFont when the run has no explicit family.
     */
    private com.itextpdf.kernel.font.PdfFont resolveRunFont(
            XWPFRun run,
            Map<String, com.itextpdf.kernel.font.PdfFont> fontCache,
            String docDefaultFont) {
        String family = run.getFontFamily();
        if (family == null || family.isBlank()) family = docDefaultFont;
        return resolveFontForFamily(family, run.isBold(), run.isItalic(), fontCache);
    }

    /**
     * Look up or load a PdfFont for the given family name and style.
     * Maps known Windows font families to their TTF file names.
     */
    private com.itextpdf.kernel.font.PdfFont resolveFontForFamily(
            String family,
            boolean bold,
            boolean italic,
            Map<String, com.itextpdf.kernel.font.PdfFont> fontCache) {
        String key = family + "|" + bold + "|" + italic;
        if (fontCache.containsKey(key)) return fontCache.get(key);

        // Map family name → [normal, bold, italic, boldItalic] file names
        String[] files = switch (family.toLowerCase()) {
            case "times new roman", "times" ->
                new String[]{"times.ttf", "timesbd.ttf", "timesi.ttf", "timesbi.ttf"};
            case "arial", "helvetica" ->
                new String[]{"arial.ttf", "arialbd.ttf", "ariali.ttf", "arialbi.ttf"};
            case "calibri" ->
                new String[]{"calibri.ttf", "calibrib.ttf", "calibrii.ttf", "calibriz.ttf"};
            case "courier new", "courier" ->
                new String[]{"cour.ttf", "courbd.ttf", "couri.ttf", "courbi.ttf"};
            case "verdana" ->
                new String[]{"verdana.ttf", "verdanab.ttf", "verdanai.ttf", "verdanaz.ttf"};
            case "georgia" ->
                new String[]{"georgia.ttf", "georgiab.ttf", "georgiai.ttf", "georgiaz.ttf"};
            case "trebuchet ms" ->
                new String[]{"trebuc.ttf", "trebucbd.ttf", "trebucit.ttf", "trebucbi.ttf"};
            case "tahoma" ->
                new String[]{"tahoma.ttf", "tahomabd.ttf", "tahoma.ttf", "tahomabd.ttf"};
            default ->
                new String[]{"times.ttf", "timesbd.ttf", "timesi.ttf", "timesbi.ttf"};
        };
        int idx = bold && italic ? 3 : bold ? 1 : italic ? 2 : 0;
        String stdFallback = bold && italic ? com.itextpdf.io.font.constants.StandardFonts.TIMES_BOLDITALIC
                           : bold          ? com.itextpdf.io.font.constants.StandardFonts.TIMES_BOLD
                           : italic        ? com.itextpdf.io.font.constants.StandardFonts.TIMES_ITALIC
                           :                 com.itextpdf.io.font.constants.StandardFonts.TIMES_ROMAN;
        com.itextpdf.kernel.font.PdfFont font = loadSystemFont(files[idx], stdFallback);
        fontCache.put(key, font);
        return font;
    }

    /** Load a system font by filename; fall back to a standard PDF font on error. */
    private com.itextpdf.kernel.font.PdfFont loadSystemFont(String fileName, String fallback) {
        String[] paths = {
            "C:/Windows/Fonts/" + fileName,
            "/usr/share/fonts/truetype/msttcorefonts/" + fileName,
            "/Library/Fonts/" + fileName
        };
        for (String p : paths) {
            try {
                if (new java.io.File(p).exists()) {
                    return com.itextpdf.kernel.font.PdfFontFactory.createFont(
                            p, com.itextpdf.io.font.PdfEncodings.IDENTITY_H,
                            com.itextpdf.kernel.font.PdfFontFactory.EmbeddingStrategy.PREFER_EMBEDDED);
                }
            } catch (Exception ignored) {}
        }
        try { return com.itextpdf.kernel.font.PdfFontFactory.createFont(fallback); }
        catch (Exception e) { throw new RuntimeException(e); }
    }

    private com.itextpdf.kernel.colors.Color parseBorderColor(String hex) {
        if (hex == null || "auto".equalsIgnoreCase(hex) || hex.length() != 6)
            return com.itextpdf.kernel.colors.ColorConstants.BLACK;
        try {
            return new com.itextpdf.kernel.colors.DeviceRgb(
                    Integer.parseInt(hex.substring(0, 2), 16),
                    Integer.parseInt(hex.substring(2, 4), 16),
                    Integer.parseInt(hex.substring(4, 6), 16));
        } catch (Exception e) {
            return com.itextpdf.kernel.colors.ColorConstants.BLACK;
        }
    }

    private int getCellColspan(XWPFTableCell cell) {
        if (cell.getCTTc().isSetTcPr() && cell.getCTTc().getTcPr().isSetGridSpan())
            return cell.getCTTc().getTcPr().getGridSpan().getVal().intValue();
        return 1;
    }

    private boolean isCellVMergeRestart(XWPFTableCell cell) {
        if (!cell.getCTTc().isSetTcPr() || !cell.getCTTc().getTcPr().isSetVMerge()) return false;
        org.openxmlformats.schemas.wordprocessingml.x2006.main.CTVMerge vm = cell.getCTTc().getTcPr().getVMerge();
        return vm.isSetVal() && vm.getVal() == org.openxmlformats.schemas.wordprocessingml.x2006.main.STMerge.RESTART;
    }

    private boolean isCellVMergeContinue(XWPFTableCell cell) {
        if (!cell.getCTTc().isSetTcPr() || !cell.getCTTc().getTcPr().isSetVMerge()) return false;
        org.openxmlformats.schemas.wordprocessingml.x2006.main.CTVMerge vm = cell.getCTTc().getTcPr().getVMerge();
        return !vm.isSetVal() || vm.getVal() != org.openxmlformats.schemas.wordprocessingml.x2006.main.STMerge.RESTART;
    }

    private XWPFTableCell getCellAtGridColInRow(XWPFTableRow row, int targetGridCol) {
        int gc = 0;
        for (XWPFTableCell cell : row.getTableCells()) {
            if (gc == targetGridCol) return cell;
            gc += getCellColspan(cell);
            if (gc > targetGridCol) return null;
        }
        return null;
    }

    private void applyCellBgColor(com.itextpdf.layout.element.Cell cell, XWPFTableCell xCell) {
        String fill = null;
        if (xCell.getCTTc().isSetTcPr() && xCell.getCTTc().getTcPr().isSetShd()) {
            org.openxmlformats.schemas.wordprocessingml.x2006.main.CTShd shd = xCell.getCTTc().getTcPr().getShd();
            if (shd.isSetFill()) fill = shd.getFill() != null ? shd.getFill().toString() : null;
        }
        if (fill == null) fill = xCell.getColor();
        if (fill != null && fill.length() == 6
                && !"auto".equalsIgnoreCase(fill) && !"FFFFFF".equalsIgnoreCase(fill)) {
            try {
                int r = Integer.parseInt(fill.substring(0, 2), 16);
                int g = Integer.parseInt(fill.substring(2, 4), 16);
                int b = Integer.parseInt(fill.substring(4, 6), 16);
                cell.setBackgroundColor(new com.itextpdf.kernel.colors.DeviceRgb(r, g, b));
            } catch (Exception ignored) {}
        }
    }

    private void applyCellVAlign(com.itextpdf.layout.element.Cell cell, XWPFTableCell xCell) {
        if (xCell.getCTTc().isSetTcPr() && xCell.getCTTc().getTcPr().isSetVAlign()) {
            String va = xCell.getCTTc().getTcPr().getVAlign().getVal().toString();
            cell.setVerticalAlignment("center".equals(va)
                    ? com.itextpdf.layout.properties.VerticalAlignment.MIDDLE
                    : "bottom".equals(va)
                    ? com.itextpdf.layout.properties.VerticalAlignment.BOTTOM
                    : com.itextpdf.layout.properties.VerticalAlignment.TOP);
        }
    }

    /**
     * Régénère un rapport existant
     */
    public Report regenerateReport(UUID reportId, Map<String, Object> updatedData) {
        Report report = reportRepository.findById(reportId)
                .orElseThrow(() -> new IllegalArgumentException("Rapport non trouvé"));

        if (updatedData != null) {
            Map<String, Object> currentData = report.getGeneratedData();
            if (currentData != null) {
                currentData.putAll(updatedData);
            } else {
                report.setGeneratedData(updatedData);
            }
        }

        Template template = templateRepository.findByName(report.getTemplateName())
                .orElseThrow(() -> new IllegalArgumentException("Template non trouvé: " + report.getTemplateName()));

        String docxBase64 = generateDOCX(template, report.getGeneratedData());
        String fileData = "pdf".equalsIgnoreCase(report.getFormat())
                ? convertDocxToPdf(docxBase64)
                : docxBase64;

        report.setFileData(fileData);
        report.setGeneratedAt(LocalDateTime.now());

        return reportRepository.save(report);
    }
}
