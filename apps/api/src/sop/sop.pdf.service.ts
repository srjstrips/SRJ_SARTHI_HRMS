import { Injectable } from "@nestjs/common";
import PDFDocument from "pdfkit";
import type { SopSubmission } from "@prisma/client";

@Injectable()
export class SopPdfService {
  async render(sop: SopSubmission): Promise<Buffer> {
    const doc = new PDFDocument({ size: "A4", margin: 48 });
    const chunks: Buffer[] = [];
    doc.on("data", (c: Buffer) => chunks.push(c));
    const done = new Promise<Buffer>((resolve) => {
      doc.on("end", () => resolve(Buffer.concat(chunks)));
    });

    // Header
    doc.fontSize(16).text("Standard Operating Procedure", { align: "center" });
    doc.moveDown(0.5);
    doc.fontSize(12).text(sop.title, { align: "center" });
    doc.moveDown();

    // Meta table
    const meta: [string, string][] = [
      ["SOP No", sop.sopNo ?? "—"],
      ["Department", sop.sopDepartment ?? "—"],
      ["Issue No", sop.issueNo ?? "—"],
      ["Revision No", sop.revisionNo ?? "—"],
      ["Issue Date", sop.issueDate?.toISOString().slice(0, 10) ?? "—"],
      ["Effective Date", sop.effectiveDate?.toISOString().slice(0, 10) ?? "—"],
    ];
    doc.fontSize(10);
    meta.forEach(([k, v]) => doc.text(`${k}: ${v}`));
    doc.moveDown();

    if (sop.purposeObjective) {
      doc.fontSize(12).text("Purpose / Objective", { underline: true });
      doc.fontSize(10).text(sop.purposeObjective);
      doc.moveDown();
    }
    if (sop.scopeText) {
      doc.fontSize(12).text("Scope", { underline: true });
      doc.fontSize(10).text(sop.scopeText);
      doc.moveDown();
    }
    if (sop.procedureJson && Array.isArray(sop.procedureJson)) {
      doc.fontSize(12).text("Procedure", { underline: true });
      doc.fontSize(9);
      (sop.procedureJson as any[]).forEach((row, i) => {
        doc.text(`${i + 1}. ${row.what ?? ""} — ${row.how ?? ""}`);
      });
      doc.moveDown();
    }
    if (sop.referenceStandard) {
      doc.fontSize(12).text("References", { underline: true });
      doc.fontSize(10).text(sop.referenceStandard);
      doc.moveDown();
    }

    // Signatures
    doc.moveDown();
    doc.fontSize(10).text("Prepared by: ______________________", { continued: false });
    doc.text("Reviewed by (HOD): ______________________");
    doc.text("Approved by (Director): ______________________");

    doc.end();
    return done;
  }
}
