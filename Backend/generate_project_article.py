import os
import zipfile
from datetime import datetime


def xml_escape(text: str) -> str:
    return (
        text.replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
        .replace('"', "&quot;")
        .replace("'", "&apos;")
    )


def png_dimensions(path: str) -> tuple[int, int]:
    with open(path, "rb") as f:
        header = f.read(24)
    if header[:8] != b"\x89PNG\r\n\x1a\n":
        raise ValueError(f"Not a PNG file: {path}")
    width = int.from_bytes(header[16:20], "big")
    height = int.from_bytes(header[20:24], "big")
    return width, height


def emu(px: int) -> int:
    return int(px * 9525)


def paragraph(text: str, bold: bool = False, size: int = 22) -> str:
    run_props = []
    if bold:
        run_props.append("<w:b/>")
    if size:
        run_props.append(f"<w:sz w:val=\"{size}\"/>")
        run_props.append(f"<w:szCs w:val=\"{size}\"/>")
    rpr = f"<w:rPr>{''.join(run_props)}</w:rPr>" if run_props else ""
    return f"<w:p><w:r>{rpr}<w:t xml:space=\"preserve\">{xml_escape(text)}</w:t></w:r></w:p>"


def spacer(lines: int = 1) -> str:
    return "".join("<w:p/>" for _ in range(lines))


def table(rows: list[list[str]]) -> str:
    cols = max(len(r) for r in rows)
    tbl_grid = "".join("<w:gridCol w:w=\"2400\"/>" for _ in range(cols))
    tr_xml = []
    for row in rows:
        cells = []
        for cell in row:
            cells.append(
                "<w:tc>"
                "<w:tcPr><w:tcW w:w=\"2400\" w:type=\"dxa\"/></w:tcPr>"
                f"<w:p><w:r><w:t xml:space=\"preserve\">{xml_escape(cell)}</w:t></w:r></w:p>"
                "</w:tc>"
            )
        tr_xml.append("<w:tr>" + "".join(cells) + "</w:tr>")
    return f"<w:tbl><w:tblGrid>{tbl_grid}</w:tblGrid>{''.join(tr_xml)}</w:tbl>"


def image_paragraph(rid: str, cx: int, cy: int, name: str) -> str:
    return (
        "<w:p>"
        "<w:r>"
        "<w:drawing>"
        "<wp:inline distT=\"0\" distB=\"0\" distL=\"0\" distR=\"0\" "
        "xmlns:wp=\"http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing\">"
        f"<wp:extent cx=\"{cx}\" cy=\"{cy}\"/>"
        "<wp:docPr id=\"1\" name=\""
        + xml_escape(name)
        + "\"/>"
        "<a:graphic xmlns:a=\"http://schemas.openxmlformats.org/drawingml/2006/main\">"
        "<a:graphicData uri=\"http://schemas.openxmlformats.org/drawingml/2006/picture\">"
        "<pic:pic xmlns:pic=\"http://schemas.openxmlformats.org/drawingml/2006/picture\">"
        "<pic:nvPicPr>"
        "<pic:cNvPr id=\"0\" name=\""
        + xml_escape(name)
        + "\"/>"
        "<pic:cNvPicPr/>"
        "</pic:nvPicPr>"
        "<pic:blipFill>"
        f"<a:blip r:embed=\"{rid}\" xmlns:r=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships\"/>"
        "<a:stretch><a:fillRect/></a:stretch>"
        "</pic:blipFill>"
        "<pic:spPr>"
        "<a:xfrm>"
        "<a:off x=\"0\" y=\"0\"/>"
        f"<a:ext cx=\"{cx}\" cy=\"{cy}\"/>"
        "</a:xfrm>"
        "<a:prstGeom prst=\"rect\"><a:avLst/></a:prstGeom>"
        "</pic:spPr>"
        "</pic:pic>"
        "</a:graphicData>"
        "</a:graphic>"
        "</wp:inline>"
        "</w:drawing>"
        "</w:r>"
        "</w:p>"
    )


def build_document_xml(images: list[dict]) -> str:
    today = datetime.now().strftime("%Y-%m-%d")
    parts = []
    parts.append(paragraph("DFS Loan Monitoring Dashboard - Project Article", bold=True, size=36))
    parts.append(paragraph(f"Date: {today}", size=22))
    parts.append(spacer())

    parts.append(paragraph("1. Executive Summary", bold=True, size=28))
    parts.append(
        paragraph(
            "This document describes the DFS Loan Monitoring Dashboard built for the DFS pilot "
            "and its operational rollout. It consolidates customer and loan activity from the "
            "dfs_customer_dashboard table into an analytics view, providing KPIs, trends, and "
            "summary tables for fast decision-making."
        )
    )
    parts.append(spacer())

    if images:
        parts.append(paragraph("Visual: Dashboard snapshot", bold=True, size=24))
        parts.append(image_paragraph(images[0]["rid"], images[0]["cx"], images[0]["cy"], images[0]["name"]))
        parts.append(spacer())

    parts.append(paragraph("2. Project Scope and Components", bold=True, size=28))
    parts.append(paragraph("Backend: FastAPI services serving customer, loan, and dashboard endpoints."))
    parts.append(paragraph("Frontend: React + Vite dashboard UI with KPI cards, charts, and tables."))
    parts.append(paragraph("Data Source: dfs_customer_dashboard (single source of truth)."))
    parts.append(spacer())

    parts.append(paragraph("3. Data Pipeline Overview", bold=True, size=28))
    parts.append(paragraph("Input: dfs_customer_dashboard rows containing customer, loan, and repayment fields."))
    parts.append(paragraph("Processing: Aggregations and KPIs computed in DashboardService."))
    parts.append(paragraph("Output: REST endpoints powering cards, charts, and summary tables."))
    parts.append(spacer())

    if len(images) > 1:
        parts.append(paragraph("Visual: DFS branding", bold=True, size=24))
        parts.append(image_paragraph(images[1]["rid"], images[1]["cx"], images[1]["cy"], images[1]["name"]))
        parts.append(spacer())

    parts.append(paragraph("4. KPI Definitions and Formulas", bold=True, size=28))
    parts.append(
        paragraph(
            "All KPIs are computed from dfs_customer_dashboard using distinct MSISDN where required. "
            "Below are the formulas used in the dashboard."
        )
    )
    parts.append(
        table(
            [
                ["Metric", "Formula / Definition"],
                ["BK Staff (Total Customers)", "Count distinct MSISDN"],
                ["Eligible Customers", "Count distinct MSISDN where credit_limit > 0"],
                ["Active Customers", "Count distinct MSISDN where limit_used > 0"],
                ["Repeat Borrowers", "Count distinct MSISDN where count(instrument_id) > 1"],
                ["Total Disbursement", "Sum(limit_used) for all records"],
                ["Total Repayment", "Sum(limit_used) where instrument_status = 'closed'"],
                ["Repayment %", "(Total Repayment / Total Disbursement) * 100"],
                ["Outstanding Amount", "Sum(limit_used) where instrument_status = 'open'"],
                ["Past Due Amount", "Sum(limit_used) where status = 'open' and repayment_date < today"],
                ["Collected Fees", "Sum(limit_used * interest_rate) where status = 'closed'"],
                ["Avg Disbursement", "Total Disbursement / Count distinct MSISDN with limit_used > 0"],
                ["Last 7 Days Loans", "Count of loans with disbursement_date in last 7 days"],
                ["Last 7 Days Disbursement", "Sum(limit_used) in last 7 days"],
                ["Last 7 Days Repayment", "Sum(limit_used) where status = 'closed' in last 7 days"],
            ]
        )
    )
    parts.append(spacer())

    parts.append(paragraph("5. Charts and Tables", bold=True, size=28))
    parts.append(paragraph("Loan Issued Over Time: Daily volume and value by disbursement_date."))
    parts.append(paragraph("Collected Fees vs Expected: Summary by type, gender, province, and age."))
    parts.append(paragraph("Payment Scenarios: Full payment, partial repayment, and auto debit summaries."))
    parts.append(spacer())

    parts.append(paragraph("6. Filters and Segmentation", bold=True, size=28))
    parts.append(paragraph("Filters include date range, gender, age group, loan type, status, and repeat/first-time."))
    parts.append(paragraph("All filters are applied consistently across KPIs, charts, and tables."))
    parts.append(spacer())

    parts.append(paragraph("7. Caching and Performance", bold=True, size=28))
    parts.append(paragraph("Dashboard endpoints cache results for fast responses and stable viewing."))
    parts.append(paragraph("Cache TTL is set to 60 seconds for stats, charts, and fee summary."))
    parts.append(paragraph("Frontend preserves last good data to avoid blank charts on refresh failures."))
    parts.append(spacer())

    parts.append(paragraph("8. Operational Notes for Pilot", bold=True, size=28))
    parts.append(paragraph("BK Staff represents the pilot customer base (distinct MSISDN)."))
    parts.append(paragraph("Eligible and Active metrics align directly to credit_limit and limit_used definitions."))
    parts.append(paragraph("Repeat borrowers reflect customers with multiple instruments in the table."))
    parts.append(spacer())

    parts.append(paragraph("9. Predictive Capabilities at 5.8M Rollout", bold=True, size=28))
    parts.append(
        paragraph(
            "With full rollout to 5.8M momo users, DFS can enable predictive capabilities such as:"
        )
    )
    parts.append(paragraph("- Eligibility scoring and propensity-to-borrow ranking."))
    parts.append(paragraph("- Repayment probability and early delinquency warning."))
    parts.append(paragraph("- Limit optimization and risk-based pricing."))
    parts.append(paragraph("- Customer segmentation for targeted outreach and retention."))
    parts.append(paragraph("- Fraud/anomaly detection on loan activity patterns."))
    parts.append(spacer())

    parts.append(paragraph("10. Handover Checklist", bold=True, size=28))
    parts.append(paragraph("- Verify dfs_customer_dashboard data ingestion and refresh schedule."))
    parts.append(paragraph("- Confirm API endpoints for stats, charts, and summaries are reachable."))
    parts.append(paragraph("- Validate pilot metrics against source data for sign-off."))
    parts.append(paragraph("- Monitor API latency and cache performance during pilot."))

    body = "".join(parts) + "<w:sectPr><w:pgSz w:w=\"12240\" w:h=\"15840\"/></w:sectPr>"
    return (
        "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>"
        "<w:document "
        "xmlns:w=\"http://schemas.openxmlformats.org/wordprocessingml/2006/main\" "
        "xmlns:r=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships\">"
        f"<w:body>{body}</w:body></w:document>"
    )


def build_docx(output_path: str, image_paths: list[str]) -> None:
    images = []
    for idx, path in enumerate(image_paths, start=1):
        if not os.path.exists(path):
            continue
        try:
            width, height = png_dimensions(path)
        except Exception:
            continue
        max_width = 520
        if width > max_width:
            scale = max_width / width
            width = int(width * scale)
            height = int(height * scale)
        images.append(
            {
                "rid": f"rId{idx}",
                "name": os.path.basename(path),
                "path": path,
                "cx": emu(width),
                "cy": emu(height),
            }
        )

    document_xml = build_document_xml(images)

    content_types = (
        "<?xml version=\"1.0\" encoding=\"UTF-8\"?>"
        "<Types xmlns=\"http://schemas.openxmlformats.org/package/2006/content-types\">"
        "<Default Extension=\"rels\" ContentType=\"application/vnd.openxmlformats-package.relationships+xml\"/>"
        "<Default Extension=\"xml\" ContentType=\"application/xml\"/>"
        "<Default Extension=\"png\" ContentType=\"image/png\"/>"
        "<Override PartName=\"/word/document.xml\" "
        "ContentType=\"application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml\"/>"
        "</Types>"
    )

    rels = (
        "<?xml version=\"1.0\" encoding=\"UTF-8\"?>"
        "<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\">"
        "<Relationship Id=\"rId1\" "
        "Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument\" "
        "Target=\"word/document.xml\"/>"
        "</Relationships>"
    )

    doc_rels_items = []
    for idx, img in enumerate(images, start=1):
        doc_rels_items.append(
            f"<Relationship Id=\"rId{idx}\" "
            "Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/image\" "
            f"Target=\"media/image{idx}.png\"/>"
        )
    doc_rels = (
        "<?xml version=\"1.0\" encoding=\"UTF-8\"?>"
        "<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\">"
        + "".join(doc_rels_items)
        + "</Relationships>"
    )

    with zipfile.ZipFile(output_path, "w", zipfile.ZIP_DEFLATED) as docx:
        docx.writestr("[Content_Types].xml", content_types)
        docx.writestr("_rels/.rels", rels)
        docx.writestr("word/document.xml", document_xml)
        docx.writestr("word/_rels/document.xml.rels", doc_rels)
        for idx, img in enumerate(images, start=1):
            with open(img["path"], "rb") as f:
                docx.writestr(f"word/media/image{idx}.png", f.read())


if __name__ == "__main__":
    repo_root = os.path.dirname(os.path.dirname(__file__))
    output_docx = os.path.join(repo_root, "DFS_DASHBOARD.docx")

    image_candidates = [
        os.path.join(
            repo_root,
            ".cursor",
            "projects",
            "c-Users-smutinda-Documents-DATA-MANAGEMENT-2026-2026-Q1-DFS-DFSLoan-v",
            "assets",
            "c__Users_smutinda_AppData_Roaming_Cursor_User_workspaceStorage_0f9a1ec65a0a46f643ba3dacd81c1db4_images_image-5e64d79f-b18b-4ee0-84bc-56fb7972c280.png",
        ),
        os.path.join(
            repo_root,
            ".cursor",
            "projects",
            "c-Users-smutinda-Documents-DATA-MANAGEMENT-2026-2026-Q1-DFS-DFSLoan-v",
            "assets",
            "c__Users_smutinda_AppData_Roaming_Cursor_User_workspaceStorage_0f9a1ec65a0a46f643ba3dacd81c1db4_images_image-4c6c1e2c-a2c7-48fa-8a70-bf93aecd4977.png",
        ),
    ]

    # Only include images that exist.
    image_paths = [p for p in image_candidates if os.path.exists(p)]
    build_docx(output_docx, image_paths)
    print(f"Created {output_docx}")
