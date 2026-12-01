import PDFDocument from 'pdfkit';

export interface ExecutiveReportPayload {
  academicYear: string;
  generatedAt: string;
  placementSummary: {
    totalStudents: number;
    uniquePlaced: number;
    totalOffers: number;
    highestLpa: number;
    avgLpa: number;
  };
  internshipSummary: {
    total: number;
    approved: number;
    completed: number;
    ppoConversions: number;
  };
  companyStats: Array<{
    name: string;
    tier: string;
    applicants: number;
    shortlisted: number;
    selected: number;
  }>;
}

export function buildExecutiveReportPdf(data: ExecutiveReportPayload): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 44, size: 'A4' });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.fontSize(18).fillColor('#142B4A').text('CAREER DEVELOPMENT CENTRE (CDC)');
    doc.fontSize(13).fillColor('#2855A6').text('Executive Placement & Internship Summary Report');
    doc.moveDown(0.3);
    doc
      .fontSize(10)
      .fillColor('#475569')
      .text(`Academic Year: ${data.academicYear} | Generated: ${data.generatedAt}`);
    doc.moveDown(1);

    doc.fontSize(12).fillColor('#142B4A').text('Placement Metrics', { underline: true });
    doc.moveDown(0.3);
    doc.fontSize(10).fillColor('#0F172A');
    doc.text(`Total Students: ${data.placementSummary.totalStudents}`);
    doc.text(`Unique Students Placed: ${data.placementSummary.uniquePlaced}`);
    doc.text(`Total Offers Recorded: ${data.placementSummary.totalOffers}`);
    doc.text(
      `Highest CTC: ${data.placementSummary.highestLpa} LPA | Average CTC: ${data.placementSummary.avgLpa} LPA`
    );
    doc.moveDown(0.8);

    doc.fontSize(12).fillColor('#142B4A').text('Internship Metrics', { underline: true });
    doc.moveDown(0.3);
    doc.fontSize(10).fillColor('#0F172A');
    doc.text(`Total Internships: ${data.internshipSummary.total}`);
    doc.text(
      `Approved: ${data.internshipSummary.approved} | Completed: ${data.internshipSummary.completed}`
    );
    doc.text(`Internship to PPO Conversions: ${data.internshipSummary.ppoConversions}`);
    doc.moveDown(0.8);

    doc
      .fontSize(12)
      .fillColor('#142B4A')
      .text('Company-Wise Recruitment Summary', { underline: true });
    doc.moveDown(0.3);
    doc.fontSize(9.5).fillColor('#0F172A');
    for (const c of data.companyStats) {
      doc.text(
        `• ${c.name} (${c.tier.toUpperCase()}): Applied ${c.applicants} | Shortlisted ${c.shortlisted} | Selected ${c.selected}`
      );
    }

    doc.end();
  });
}

export function buildStudentDossierPdf(student: {
  name: string;
  regNumber: string;
  email: string;
  branch: string;
  degree: string;
  graduationYear: number;
  currentCgpa: number;
  tenthPercentage?: number | null;
  twelfthPercentage?: number | null;
  activeBacklogs: number;
  verificationStatus: string;
  placementStatus: string;
  leetcodeUsername?: string | null;
}): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 44, size: 'A4' });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.fontSize(18).fillColor('#142B4A').text('CDC VERIFIED STUDENT PROFILE DOSSIER');
    doc.moveDown(0.5);
    doc.fontSize(11).fillColor('#0F172A');
    doc.text(`Name: ${student.name}`);
    doc.text(`Registration Number: ${student.regNumber}`);
    doc.text(`Institutional Email: ${student.email}`);
    doc.text(
      `Degree & Branch: ${student.degree} - ${student.branch} (Batch ${student.graduationYear})`
    );
    doc.moveDown(0.5);
    doc.text(`Current CGPA: ${student.currentCgpa} | Active Backlogs: ${student.activeBacklogs}`);
    doc.text(
      `10th Marks: ${student.tenthPercentage ?? '-'}% | 12th Marks: ${student.twelfthPercentage ?? '-'}%`
    );
    doc.text(`Verification Status: ${student.verificationStatus}`);
    doc.text(`Placement Status: ${student.placementStatus}`);
    if (student.leetcodeUsername) {
      doc.text(`LeetCode Handle: @${student.leetcodeUsername}`);
    }
    doc.end();
  });
}
