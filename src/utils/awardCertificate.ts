import { jsPDF } from 'jspdf';
import { CertificateConfig, InstituteContact } from '../types';
import { INSTITUTE_LOGO_IMAGE } from '../data/seedData';
import { RankedStudentEntry } from './awards';
import { formatReadableDate, getTodayISO } from './helpers';

function loadImageSafe(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawCornerRosette(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  sx: number,
  sy: number
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sx, sy);

  // Outer gold & navy corner flourish
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(0, 110);
  ctx.lineTo(0, 0);
  ctx.lineTo(110, 0);
  ctx.stroke();

  ctx.strokeStyle = '#C59B27';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(18, 92);
  ctx.lineTo(18, 18);
  ctx.lineTo(92, 18);
  ctx.stroke();

  // Ornate loop
  ctx.beginPath();
  ctx.moveTo(18, 64);
  ctx.quadraticCurveTo(56, 56, 64, 18);
  ctx.strokeStyle = '#1E3A8A';
  ctx.lineWidth = 4;
  ctx.stroke();

  // Gold diamond jewel
  ctx.fillStyle = '#D4AF37';
  ctx.beginPath();
  ctx.moveTo(28, 14);
  ctx.lineTo(42, 28);
  ctx.lineTo(28, 42);
  ctx.lineTo(14, 28);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Inner dot
  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.arc(28, 28, 3.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawGoldSeal(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rankLabel: string
) {
  ctx.save();
  ctx.translate(cx, cy);

  // Subtle ribbon tails behind seal
  ctx.fillStyle = '#1E3A8A';
  ctx.beginPath();
  ctx.moveTo(-36, 48);
  ctx.lineTo(-54, 128);
  ctx.lineTo(-26, 110);
  ctx.lineTo(-8, 130);
  ctx.lineTo(4, 52);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.moveTo(36, 48);
  ctx.lineTo(54, 128);
  ctx.lineTo(26, 110);
  ctx.lineTo(8, 130);
  ctx.lineTo(-4, 52);
  ctx.closePath();
  ctx.fill();

  // Starburst outer gold rim
  const spikes = 28;
  const outerR = 76;
  const innerR = 66;
  ctx.beginPath();
  for (let i = 0; i < spikes * 2; i += 1) {
    const angle = (i * Math.PI) / spikes;
    const r = i % 2 === 0 ? outerR : innerR;
    const px = Math.cos(angle) * r;
    const py = Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  const rimGrad = ctx.createLinearGradient(-outerR, -outerR, outerR, outerR);
  rimGrad.addColorStop(0, '#F3D27A');
  rimGrad.addColorStop(0.5, '#C59B27');
  rimGrad.addColorStop(1, '#8C6508');
  ctx.fillStyle = rimGrad;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#7A5405';
  ctx.stroke();

  // Inner embossed circle
  ctx.beginPath();
  ctx.arc(0, 0, 56, 0, Math.PI * 2);
  ctx.fillStyle = '#0F172A';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#F3D27A';
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, 48, 0, Math.PI * 2);
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = 'rgba(243, 210, 122, 0.75)';
  ctx.stroke();

  ctx.fillStyle = '#FDE68A';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 26px Georgia, serif';
  ctx.fillText(rankLabel, 0, -10);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText('OFFICIAL', 0, 14);
  ctx.fillStyle = '#F3D27A';
  ctx.font = 'bold 11px sans-serif';
  ctx.fillText('EXCELLENCE SEAL', 0, 29);

  ctx.restore();
}

/**
 * Generates and downloads a premium, print-ready landscape PDF Award Certificate
 * for Student of the Year / Student of the Month winners.
 */
export async function downloadAwardCertificatePDF(
  entry: RankedStudentEntry,
  config: CertificateConfig,
  contact: InstituteContact
): Promise<string> {
  const W = 2400;
  const H = 1700;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas not supported on this device.');

  // 1. Luxury ivory parchment background with soft radial glow
  const bgGrad = ctx.createRadialGradient(W / 2, H / 2, 160, W / 2, H / 2, W * 0.65);
  bgGrad.addColorStop(0, '#FFFFFF');
  bgGrad.addColorStop(0.65, '#FFFCF5');
  bgGrad.addColorStop(1, '#F5ECD7');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // Subtle decorative diagonal watermark pattern
  ctx.save();
  ctx.strokeStyle = 'rgba(197, 155, 39, 0.06)';
  ctx.lineWidth = 2;
  for (let i = -H; i < W + H; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + H * 0.65, H);
    ctx.stroke();
  }
  ctx.restore();

  // Subtle center watermark text
  ctx.save();
  ctx.translate(W / 2, H / 2 + 25);
  ctx.fillStyle = 'rgba(30, 58, 138, 0.035)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 260px Georgia, serif';
  ctx.fillText('JIT', 0, -40);
  ctx.font = 'bold 46px Georgia, serif';
  ctx.fillText('EXCELLENCE', 0, 110);
  ctx.restore();

  // 2. Navy & Gold Ornamental Double Frame
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 24;
  ctx.strokeRect(48, 48, W - 96, H - 96);

  const goldBorderGrad = ctx.createLinearGradient(0, 0, W, H);
  goldBorderGrad.addColorStop(0, '#B8860B');
  goldBorderGrad.addColorStop(0.35, '#F3D27A');
  goldBorderGrad.addColorStop(0.65, '#C59B27');
  goldBorderGrad.addColorStop(1, '#8C6508');
  ctx.strokeStyle = goldBorderGrad;
  ctx.lineWidth = 8;
  ctx.strokeRect(78, 78, W - 156, H - 156);

  ctx.strokeStyle = '#1E3A8A';
  ctx.lineWidth = 3;
  ctx.strokeRect(104, 104, W - 208, H - 208);

  // Corner rosettes
  drawCornerRosette(ctx, 94, 94, 1, 1);
  drawCornerRosette(ctx, W - 94, 94, -1, 1);
  drawCornerRosette(ctx, 94, H - 94, 1, -1);
  drawCornerRosette(ctx, W - 94, H - 94, -1, -1);

  // 3. Official JIT Logo at top center
  const logoImg = await loadImageSafe(INSTITUTE_LOGO_IMAGE);
  const logoBottomY = 290;
  if (logoImg) {
    const maxH = 148;
    const scale = maxH / logoImg.height;
    const lw = Math.min(340, logoImg.width * scale);
    const lh = logoImg.height * (lw / logoImg.width);
    ctx.drawImage(logoImg, W / 2 - lw / 2, 136, lw, lh);
  } else {
    ctx.fillStyle = '#1E3A8A';
    ctx.textAlign = 'center';
    ctx.font = 'bold 58px Georgia, serif';
    ctx.fillText('JIT', W / 2, 235);
  }

  // 4. Institute Header
  ctx.textAlign = 'center';
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 50px Georgia, serif';
  ctx.fillText('JHARNA INSTITUTE OF TECHNOLOGY (JIT)', W / 2, logoBottomY + 48);

  ctx.fillStyle = '#8C6508';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText(
    `ISO 9001:2015 CERTIFIED COMPUTER TRAINING INSTITUTE  ·  REG NO: ${config.registrationNo || 'INQ/WB-46794/0724'}`,
    W / 2,
    logoBottomY + 90
  );

  // Decorative gold rule
  ctx.strokeStyle = '#C59B27';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 420, logoBottomY + 120);
  ctx.lineTo(W / 2 + 420, logoBottomY + 120);
  ctx.stroke();

  // 5. Certificate Title Banner
  ctx.fillStyle = '#1E3A8A';
  ctx.font = 'bold 84px Georgia, serif';
  ctx.fillText('CERTIFICATE OF ACHIEVEMENT', W / 2, 520);

  // Award Ribbon Pill
  const ribbonText = `${entry.awardTitle.toUpperCase()}  ·  ${entry.periodLabel.toUpperCase()}  ·  RANK #${entry.rank}`;
  ctx.font = 'bold 28px sans-serif';
  const ribbonW = Math.min(W - 420, ctx.measureText(ribbonText).width + 110);
  const ribbonX = W / 2 - ribbonW / 2;
  const ribbonY = 562;
  const ribbonH = 66;

  const ribbonGrad = ctx.createLinearGradient(ribbonX, ribbonY, ribbonX + ribbonW, ribbonY + ribbonH);
  ribbonGrad.addColorStop(0, '#0F172A');
  ribbonGrad.addColorStop(0.5, '#1E3A8A');
  ribbonGrad.addColorStop(1, '#0F172A');
  ctx.fillStyle = ribbonGrad;
  ctx.beginPath();
  ctx.roundRect(ribbonX, ribbonY, ribbonW, ribbonH, 33);
  ctx.fill();
  ctx.strokeStyle = '#D4AF37';
  ctx.lineWidth = 3.5;
  ctx.stroke();

  ctx.fillStyle = '#FDE68A';
  ctx.textBaseline = 'middle';
  ctx.fillText(ribbonText, W / 2, ribbonY + ribbonH / 2 + 1);
  ctx.textBaseline = 'alphabetic';

  // 6. Presentation Copy & Student Name
  ctx.fillStyle = '#475569';
  ctx.font = 'italic 34px Georgia, serif';
  ctx.fillText('This prestigious honor is proudly presented to', W / 2, 706);

  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 92px Georgia, serif';
  const safeStudentName = entry.student.name.toUpperCase();
  ctx.fillText(safeStudentName, W / 2, 822);

  // Underline beneath Student Name
  const nameWidth = Math.min(1300, Math.max(640, ctx.measureText(safeStudentName).width + 80));
  ctx.strokeStyle = '#C59B27';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(W / 2 - nameWidth / 2, 850);
  ctx.lineTo(W / 2 + nameWidth / 2, 850);
  ctx.stroke();

  // Body achievement statement
  ctx.fillStyle = '#334155';
  ctx.font = '32px Georgia, serif';
  ctx.fillText(
    `for outstanding excellence in examinations and exemplary discipline in`,
    W / 2,
    928
  );
  ctx.fillStyle = '#1E3A8A';
  ctx.font = 'bold 36px Georgia, serif';
  ctx.fillText(`${entry.courseName} (${entry.courseCode})`, W / 2, 982);

  // 7. Score, Percentage, Period & Fee Regularity Metric Boxes
  const cardY = 1044;
  const cardH = 112;
  const cards = [
    { label: 'EXAM SCORE', value: `${entry.points} Points` },
    { label: 'AVERAGE %', value: `${entry.averagePercentage}%` },
    { label: 'AWARD PERIOD', value: entry.periodLabel },
    {
      label: 'FEE REGULARITY',
      value: entry.isPaymentRegular ? 'Up to Date (0 Due)' : 'Active Merit',
    },
  ];
  const gap = 36;
  const totalCardW = 1660;
  const singleW = (totalCardW - gap * (cards.length - 1)) / cards.length;
  const startX = W / 2 - totalCardW / 2;

  cards.forEach((c, idx) => {
    const bx = startX + idx * (singleW + gap);
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#D4AF37';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(bx, cardY, singleW, cardH, 16);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#64748B';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText(c.label, bx + singleW / 2, cardY + 38);

    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 30px Georgia, serif';
    ctx.fillText(c.value, bx + singleW / 2, cardY + 82);
  });

  // 8. Signature, Gold Seal & Date Row
  const baseLineY = 1396;
  const issuedDateLabel = formatReadableDate(getTodayISO());

  // Left: Date of Issue
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 30px Georgia, serif';
  ctx.fillText(issuedDateLabel, 470, baseLineY - 22);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(290, baseLineY);
  ctx.lineTo(650, baseLineY);
  ctx.stroke();
  ctx.fillStyle = '#475569';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('DATE OF ISSUE', 470, baseLineY + 34);

  // Center: Gold Embossed Excellence Seal
  drawGoldSeal(ctx, W / 2, 1344, `#${entry.rank}`);

  // Right: Director Signature
  ctx.fillStyle = '#1E3A8A';
  ctx.font = 'italic bold 36px Georgia, serif';
  ctx.fillText(config.directorName || 'Dr. Rajeev Kumar Sinha', W - 470, baseLineY - 22);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(W - 650, baseLineY);
  ctx.lineTo(W - 290, baseLineY);
  ctx.stroke();
  ctx.fillStyle = '#475569';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText(
    (config.directorTitle || 'Director & Principal').toUpperCase(),
    W - 470,
    baseLineY + 34
  );

  // 9. Contact Details Footer
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.16)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(220, 1516);
  ctx.lineTo(W - 220, 1516);
  ctx.stroke();

  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText(
    `Contact: ${contact.phone}   |   Email: ${contact.email}`,
    W / 2,
    1560
  );
  ctx.fillStyle = '#64748B';
  ctx.font = '18px sans-serif';
  ctx.fillText(
    `Award ID: JIT-${entry.awardKey.toUpperCase()}-R${entry.rank}  ·  Official One-Time Digital Award Certificate`,
    W / 2,
    1595
  );

  // Export high-res landscape PDF
  const dataUrl = canvas.toDataURL('image/jpeg', 0.94);
  const pdf = new jsPDF({
    orientation: 'landscape',
    unit: 'pt',
    format: 'a4',
  });
  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  pdf.addImage(dataUrl, 'JPEG', 0, 0, pageW, pageH);

  const safeName =
    entry.student.name.trim().replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '') ||
    'Student';
  const typeTag = entry.awardType === 'year' ? 'Student_of_the_Year' : 'Student_of_the_Month';
  const fileName = `JIT_${typeTag}_${entry.periodLabel.replace(/\s+/g, '_')}_${safeName}.pdf`;
  pdf.save(fileName);
  return fileName;
}
