package com.example.reporting.service;

import lombok.extern.slf4j.Slf4j;
import org.apache.poi.hssf.usermodel.HSSFWorkbook;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.InputStream;
import java.util.*;
import java.util.regex.*;

/**
 * Parser for SWIFT MT950 Statement Messages delivered as multi-sheet Excel files.
 *
 * File structure (confirmed from actual files):
 *  - Each sheet = one bank statement for one day
 *  - Sheet name format: {BANK}_{DDMMYYYY}  (e.g. "CITIUS_03032026")
 *  - Block 4 is at Row 28, Column A (fixed position), contains labeled SWIFT fields:
 *      F20: Transaction Reference Number
 *               0VUH17J8QO
 *      F25: Account Identification
 *               USD000001122
 *      F60M: Opening Balance - ...
 *               DCMark: D/C Mark:          C
 *               Date:          260303          2026 Mar 03
 *               Currency:          USD
 *               Amount:          42 857,02          #42 857,02#
 *      F61: Statement Line   (repeats for each transaction)
 *               Value Date:          260303          2026 Mar 03
 *               Entry Date:          0303          Mar 03
 *               DebitCreditMark: Debit/Credit Mark:          D
 *               Amount:          6 308,59          #6 308,59#
 *               Transaction Type:          N
 *               Identification Code:          TRF
 *               Reference for the Account Owner:          GEUIDJIPNF
 *               Reference of the Account Servicing Institution:          //ALT2603038F3GR94S
 *               Supplementary Details:
 *                         IN FAVOR OF KUUOYC3RWQ
 *      F62M: Closing Balance - ...  (same structure as F60M)
 *
 * Header fields from fixed Excel rows:
 *  - Row 12 Col B: Sender BIC
 *  - Row 13 Col B: Receiver BIC
 *  - Row 14 Col B: Transaction Reference (message-level)
 *  - Row 22 Col D: Sender Institution Name
 *  - Row 24 Col D: Receiver Institution Name
 *
 * Output: one row per F61 (Statement Line), with header/balance fields repeated.
 */
@Slf4j
@Service
public class SwiftMt950ParserService {

    /** Sheet name pattern: {BANK}_{DDMMYYYY} */
    private static final Pattern SHEET_NAME_PAT =
        Pattern.compile("^(.+?)_(\\d{2})(\\d{2})(\\d{4})$");

    /** Start of an F-section line: F20:, F25:, F60M:, F61:, F62M:, etc. */
    private static final Pattern F_SECTION_START =
        Pattern.compile("^(F\\d+[A-Z]?): ");

    /** Amount encoded as #value# (may have spaces as thousand separators) */
    private static final Pattern HASH_AMOUNT =
        Pattern.compile("#([^#]+)#");

    // ─────────────────────────────────────────────────────────────────────────

    public List<Map<String, Object>> parse(MultipartFile file) throws Exception {
        List<Map<String, Object>> result = new ArrayList<>();
        String fileName = file.getOriginalFilename();

        try (InputStream is = file.getInputStream()) {
            Workbook workbook = (fileName != null && fileName.toLowerCase().endsWith(".xls"))
                ? new HSSFWorkbook(is)
                : new XSSFWorkbook(is);

            for (int s = 0; s < workbook.getNumberOfSheets(); s++) {
                Sheet sheet = workbook.getSheetAt(s);
                try {
                    List<Map<String, Object>> rows = parseSheet(sheet, fileName);
                    result.addAll(rows);
                } catch (Exception e) {
                    log.warn("SWIFT MT950 — sheet '{}' error: {}", sheet.getSheetName(), e.getMessage(), e);
                }
            }
            workbook.close();
        }

        log.info("SWIFT MT950 '{}': {} transactions parsed", fileName, result.size());
        return result;
    }

    // ─────────────────────────────────────────────────────────────────────────

    private List<Map<String, Object>> parseSheet(Sheet sheet, String fileName) {
        String sheetName = sheet.getSheetName();

        // Bank and date from sheet name
        String banque = sheetName;
        String dateReleve = null;
        Matcher snm = SHEET_NAME_PAT.matcher(sheetName);
        if (snm.matches()) {
            banque     = snm.group(1).trim();
            // (DD)(MM)(YYYY) → YYYY-MM-DD
            dateReleve = snm.group(4) + "-" + snm.group(3) + "-" + snm.group(2);
        }

        // ── Header metadata from fixed Excel rows ──────────────────────────
        // Row 12 Col B (0-indexed: row 11, col 1) → Sender BIC
        // Row 13 Col B (row 12, col 1)            → Receiver BIC
        // Row 14 Col B (row 13, col 1)            → Transaction Reference
        // Row 22 Col D (row 21, col 3)            → Sender Institution Name
        // Row 24 Col D (row 23, col 3)            → Receiver Institution Name
        String expediteurBic    = cellText(sheet, 11, 1);
        String destinataireBic  = cellText(sheet, 12, 1);
        String referenceMessage = cellText(sheet, 13, 1);
        String destinataire     = firstLine(cellText(sheet, 23, 3));

        // ── Block 4: Row 28 Col A (0-indexed: row 27, col 0) ──────────────
        // Also scan all cells as fallback (some files may differ slightly)
        String block4 = cellText(sheet, 27, 0);
        if (block4 == null || !block4.contains("F20:")) {
            block4 = findBlock4(sheet);
        }

        if (block4 == null) {
            log.warn("SWIFT MT950 — sheet '{}': Block 4 not found", sheetName);
            return Collections.emptyList();
        }

        // ── Parse Block 4 F-sections ───────────────────────────────────────
        Map<String, List<String>> sections = parseFSections(block4);

        // F20: Transaction Reference Number
        String refF20 = extractSingleValue(first(sections, "F20"));

        // F25: Account Identification
        String compte = extractSingleValue(first(sections, "F25"));

        // F28C: Statement Number
        // F60M / F60F: Opening Balance
        String[] openBal  = parseBalance(firstNonNull(sections, "F60M", "F60F"));
        String devise = openBal.length >= 3 ? openBal[2] : "";

        // F62M / F62F: Closing Balance
        String[] closeBal = parseBalance(firstNonNull(sections, "F62M", "F62F"));

        // F61: Statement Lines (one per transaction)
        List<String> f61List = sections.getOrDefault("F61", Collections.emptyList());

        if (f61List.isEmpty()) {
            log.warn("SWIFT MT950 — sheet '{}': no F61 transactions found", sheetName);
        }

        List<Map<String, Object>> rows = new ArrayList<>();
        for (String f61Content : f61List) {
            Map<String, String> tx = parseF61(f61Content);

            Map<String, Object> r = new LinkedHashMap<>();
            r.put("feuille",           sheetName);
            r.put("fichier",           fileName != null ? fileName : "");
            r.put("banque",            banque);
            r.put("date_releve",       dateReleve  != null ? dateReleve  : "");
            r.put("expediteur_bic",    nvl(expediteurBic));
            r.put("destinataire_bic",  nvl(destinataireBic));
            r.put("destinataire",      nvl(destinataire));
            r.put("reference_message", nvl(referenceMessage));
            r.put("reference_f20",     nvl(refF20));
            r.put("compte",            nvl(compte));
            r.put("devise",            devise);

            r.put("solde_ouverture_sens",    openBal.length > 0 ? openBal[0] : "");
            r.put("solde_ouverture_date",    openBal.length > 1 ? openBal[1] : "");
            r.put("solde_ouverture_montant", openBal.length > 3 ? openBal[3] : "");

            r.put("solde_cloture_sens",    closeBal.length > 0 ? closeBal[0] : "");
            r.put("solde_cloture_date",    closeBal.length > 1 ? closeBal[1] : "");
            r.put("solde_cloture_montant", closeBal.length > 3 ? closeBal[3] : "");

            r.put("date_valeur",         nvl(tx.get("date_valeur")));
            r.put("date_comptable",      nvl(tx.get("date_comptable")));
            r.put("sens",                nvl(tx.get("sens")));
            r.put("montant",             nvl(tx.get("montant")));
            r.put("type_transaction",    nvl(tx.get("type_transaction")));
            r.put("code_identification", nvl(tx.get("code_identification")));
            r.put("reference_donneur",   nvl(tx.get("reference_donneur")));
            r.put("reference_banque",    ""); // not separately stored in this format
            r.put("detail",              nvl(tx.get("detail")));

            rows.add(r);
        }
        return rows;
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Block 4 section splitting
    // ─────────────────────────────────────────────────────────────────────────

    /**
     * Splits the Block 4 text into F-sections.
     * F61 may appear multiple times → stored as a list.
     * Returns tag → list of section contents (lines after the opening FXX: line).
     */
    private Map<String, List<String>> parseFSections(String block4) {
        Map<String, List<String>> result = new LinkedHashMap<>();
        String currentTag = null;
        StringBuilder currentContent = new StringBuilder();

        for (String line : block4.split("\\r?\\n", -1)) {
            Matcher m = F_SECTION_START.matcher(line);
            if (m.find()) {
                if (currentTag != null) {
                    result.computeIfAbsent(currentTag, k -> new ArrayList<>())
                          .add(currentContent.toString());
                }
                currentTag = m.group(1);
                currentContent = new StringBuilder();
                // The rest of the opening line (after "FXX: ") is the section title — skip it
            } else if (currentTag != null) {
                if (currentContent.length() > 0) currentContent.append("\n");
                currentContent.append(line);
            }
        }
        if (currentTag != null) {
            result.computeIfAbsent(currentTag, k -> new ArrayList<>())
                  .add(currentContent.toString());
        }
        return result;
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Balance field (F60M / F60F / F62M / F62F)
    // ─────────────────────────────────────────────────────────────────────────

    /**
     * Parses a balance section content.
     * Returns [sens, dateISO, currency, amount]
     *
     * Sub-lines look like:
     *   DCMark: D/C Mark:          C
     *   Date:          260303          2026 Mar 03
     *   Currency:          USD          USD
     *   Amount:          42 857,02          #42 857,02#
     */
    private String[] parseBalance(String content) {
        if (content == null || content.trim().isEmpty()) return new String[0];
        String sens = "", date = "", currency = "", amount = "";

        for (String line : content.split("\\r?\\n")) {
            String lower = line.toLowerCase();
            if (lower.contains("d/c mark:")) {
                sens = extractLastToken(line);
            } else if (lower.matches(".*\\bdate:.*")) {
                date = formatDate6(extractFirstValueToken(line));
            } else if (lower.contains("currency:")) {
                currency = extractLastToken(line);
            } else if (lower.contains("amount:")) {
                amount = extractHashAmount(line);
                if (amount.isEmpty()) {
                    amount = extractFirstValueToken(line).replaceAll("[\\s\u00A0]", "").replace(",", ".");
                }
            }
        }
        return new String[]{sens, date, currency, amount};
    }


    // ─────────────────────────────────────────────────────────────────────────
    // F61: Statement Line
    // ─────────────────────────────────────────────────────────────────────────

    /**
     * Parses one F61 section content into transaction fields.
     *
     * Sub-lines:
     *   Value Date:          260303          2026 Mar 03
     *   Entry Date:          0303          Mar 03
     *   DebitCreditMark: Debit/Credit Mark:          D
     *   Amount:          6 308,59          #6 308,59#
     *   Transaction Type:          N
     *   Identification Code:          TRF
     *   Reference for the Account Owner:          GEUIDJIPNF
     *   Reference of the Account Servicing Institution:          //ALT2603038F3GR94S
     *   Supplementary Details:
     *             IN FAVOR OF KUUOYC3RWQ
     */
    private Map<String, String> parseF61(String content) {
        Map<String, String> r = new HashMap<>();
        r.put("date_valeur", "");
        r.put("date_comptable", "");
        r.put("sens", "");
        r.put("montant", "");
        r.put("type_transaction", "");
        r.put("code_identification", "");
        r.put("reference_donneur", "");
        r.put("detail", "");

        boolean inSupplementary = false;
        StringBuilder detail = new StringBuilder();
        String txType = "", idCode = "";

        for (String line : content.split("\\r?\\n")) {
            String lower = line.toLowerCase();
            String trimmed = line.trim();

            if (lower.contains("value date:")) {
                r.put("date_valeur", formatDate6(extractFirstValueToken(line)));

            } else if (lower.contains("entry date:")) {
                // entry date is MMDD; we need the year from value date to make full ISO date
                String mmdd = extractFirstValueToken(line);
                String yyFromVD = r.get("date_valeur").replaceAll("-(.*)", ""); // "2026"
                r.put("date_comptable", formatDate4(mmdd, yyFromVD));

            } else if (lower.contains("debit") && lower.contains("credit") && lower.contains("mark:")) {
                r.put("sens", extractLastToken(line));

            } else if (lower.contains("amount:") && !lower.contains("d/c")) {
                String amt = extractHashAmount(line);
                if (amt.isEmpty()) {
                    amt = extractFirstValueToken(line).replaceAll("[\\s\u00A0]", "").replace(",", ".");
                }
                r.put("montant", amt);

            } else if (lower.contains("transaction type:")) {
                txType = extractLastToken(line);

            } else if (lower.contains("identification code:")) {
                idCode = extractLastToken(line);

            } else if (lower.contains("reference for the account owner:")) {
                r.put("reference_donneur", extractValueAfterLastColon(line));

            } else if (lower.contains("reference of the account servicing institution:")) {
                String ref = extractValueAfterLastColon(line);
                if (ref.startsWith("//")) ref = ref.substring(2);
                r.put("code_identification", ref);

            } else if (lower.contains("supplementary details:")) {
                inSupplementary = true;

            } else if (inSupplementary && !trimmed.isEmpty()) {
                if (detail.length() > 0) detail.append(" ");
                detail.append(trimmed);
            }
        }

        // 4-char SWIFT code = Transaction Type (1 char, e.g. "N") + Identification Code (3 chars, e.g. "TRF")
        r.put("type_transaction", (txType + idCode).trim());
        r.put("detail", detail.toString());
        return r;
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Value extraction helpers
    // ─────────────────────────────────────────────────────────────────────────

    /**
     * For a line like "          0VUH17J8QO      " (single value line),
     * or "          Amount:          42 857,02          #42 857,02#"
     * → returns the trimmed first non-empty token (before any spaces-of-2+).
     */
    private String extractSingleValue(String content) {
        if (content == null) return "";
        for (String line : content.split("\\r?\\n")) {
            String trimmed = line.trim();
            if (!trimmed.isEmpty()) {
                // Take the first segment split by 2+ consecutive spaces
                String[] parts = trimmed.split("\\s{2,}");
                if (parts.length > 0 && !parts[0].trim().isEmpty()) {
                    return parts[0].trim();
                }
            }
        }
        return "";
    }

    /**
     * From a line like "          Value Date:          260303          2026 Mar 03",
     * extracts the first value token after the LAST colon.
     * → "260303"
     */
    private String extractFirstValueToken(String line) {
        int colonIdx = line.lastIndexOf(':');
        if (colonIdx < 0) return line.trim();
        String after = line.substring(colonIdx + 1).trim();
        // Split by 2+ spaces (or tabs), take first part
        String[] parts = after.split("[\\s\u00A0]{2,}");
        if (parts.length > 0 && !parts[0].trim().isEmpty()) return parts[0].trim();
        return after.trim();
    }

    /**
     * From a line like "          DebitCreditMark: Debit/Credit Mark:          D          ",
     * returns the last non-empty whitespace-split token → "D".
     */
    private String extractLastToken(String line) {
        String[] tokens = line.trim().split("[\\s\u00A0]+");
        for (int i = tokens.length - 1; i >= 0; i--) {
            if (!tokens[i].isEmpty()) return tokens[i];
        }
        return "";
    }

    /**
     * From a line like "          Reference for the Account Owner:          GEUIDJIPNF          ",
     * returns everything after the last colon, trimmed.
     */
    private String extractValueAfterLastColon(String line) {
        int colonIdx = line.lastIndexOf(':');
        if (colonIdx < 0) return line.trim();
        return line.substring(colonIdx + 1).trim();
    }

    /**
     * Extracts amount from #value# pattern (e.g. "#42 857,02#" → "42857.02").
     * Returns empty string if pattern not found.
     */
    private String extractHashAmount(String line) {
        Matcher m = HASH_AMOUNT.matcher(line);
        if (m.find()) {
            return m.group(1).replaceAll("[\\s\u00A0]", "").replace(",", ".");
        }
        return "";
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Date helpers
    // ─────────────────────────────────────────────────────────────────────────

    /** YYMMDD → YYYY-MM-DD */
    private String formatDate6(String yymmdd) {
        if (yymmdd == null || yymmdd.length() != 6) return yymmdd != null ? yymmdd : "";
        return "20" + yymmdd.substring(0, 2) + "-" + yymmdd.substring(2, 4) + "-" + yymmdd.substring(4, 6);
    }

    /**
     * MMDD entry date → YYYY-MM-DD, using the full year already computed for value date.
     * @param mmdd e.g. "0303"
     * @param isoYear e.g. "2026" (from value date YYYY-MM-DD)
     */
    private String formatDate4(String mmdd, String isoYear) {
        if (mmdd == null || mmdd.length() != 4) return mmdd != null ? mmdd : "";
        return isoYear + "-" + mmdd.substring(0, 2) + "-" + mmdd.substring(2, 4);
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Block 4 location helpers
    // ─────────────────────────────────────────────────────────────────────────

    /**
     * Scans all cells to find a cell whose value contains "F20:" and "F61:".
     * Used as fallback when the fixed row position doesn't have Block 4.
     */
    private String findBlock4(Sheet sheet) {
        for (int ri = 0; ri <= sheet.getLastRowNum(); ri++) {
            Row row = sheet.getRow(ri);
            if (row == null) continue;
            for (int ci = row.getFirstCellNum(); ci < row.getLastCellNum(); ci++) {
                String val = cellTextRaw(row.getCell(ci));
                if (val != null && val.contains("F20:") && val.contains("F61:")) {
                    return val;
                }
            }
        }
        return null;
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Excel cell helpers
    // ─────────────────────────────────────────────────────────────────────────

    /** Gets cell text at (rowIndex 0-based, colIndex 0-based), returns null if missing. */
    private String cellText(Sheet sheet, int rowIdx, int colIdx) {
        Row row = sheet.getRow(rowIdx);
        if (row == null) return null;
        return cellTextRaw(row.getCell(colIdx));
    }

    private String cellTextRaw(Cell cell) {
        if (cell == null) return null;
        switch (cell.getCellType()) {
            case STRING:  return cell.getStringCellValue();
            case NUMERIC: return String.valueOf(cell.getNumericCellValue());
            case BOOLEAN: return String.valueOf(cell.getBooleanCellValue());
            case FORMULA:
                try { return cell.getStringCellValue(); }
                catch (Exception e) {
                    try { return String.valueOf(cell.getNumericCellValue()); }
                    catch (Exception ex) { return null; }
                }
            default: return null;
        }
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Map/list helpers
    // ─────────────────────────────────────────────────────────────────────────

    private String first(Map<String, List<String>> sections, String tag) {
        List<String> vals = sections.get(tag);
        return (vals != null && !vals.isEmpty()) ? vals.get(0) : null;
    }

    private String firstNonNull(Map<String, List<String>> sections, String... tags) {
        for (String tag : tags) {
            String v = first(sections, tag);
            if (v != null) return v;
        }
        return null;
    }

    private String firstLine(String s) {
        if (s == null) return null;
        int nl = s.indexOf('\n');
        return nl >= 0 ? s.substring(0, nl).trim() : s.trim();
    }

    private String nvl(String s) {
        return s != null ? s : "";
    }
}
