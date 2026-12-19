import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { jsPDF } from 'jspdf';
import { Download, FileDown, Printer, User } from 'lucide-react';
import { CertificateConfig, Course, Student } from '../types';
import {
  DEFAULT_ISO_BADGE_IMAGE,
  DEFAULT_SCOTLAND_CREST_IMAGE,
  INSTITUTE_LOGO_IMAGE,
} from '../data/seedData';
import {
  buildCertificateFileName,
  getShortGradeFromPoints,
} from '../utils/helpers';

interface CertificateRendererProps {
  student: Student;
  course?: Course;
  config: CertificateConfig;
  showActions?: boolean;
  onActionSuccess?: (message: string) => void;
}

/**
 * Helper to load an image safely for high-res Canvas export
 */
function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

/**
 * Draws an ornate royal-blue Celtic knotwork corner motif onto a 2D canvas context
 * with origin (0, 0) as the outer corner pointing inward towards (+x, +y).
 */
function drawCelticCornerCanvas(ctx: CanvasRenderingContext2D, size: number) {
  ctx.save();
  // Crisp white backing square so border lines terminate cleanly behind the motif
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, size * 0.96, size * 0.96);

  const s = size / 100;
  ctx.scale(s, s);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Outer blue corner bracket accent
  ctx.strokeStyle = '#1E3A8A';
  ctx.lineWidth = 4.2;
  ctx.beginPath();
  ctx.moveTo(4, 96);
  ctx.lineTo(4, 4);
  ctx.lineTo(96, 4);
  ctx.stroke();

  // Inner parallel accent line
  ctx.strokeStyle = '#2563EB';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(11, 90);
  ctx.lineTo(11, 11);
  ctx.lineTo(90, 11);
  ctx.stroke();

  // Woven Celtic corner loops (diagonal ribbon)
  const drawRibbon = (drawPath: () => void, width = 9.5) => {
    // Deep blue outer outline
    ctx.strokeStyle = '#1E3A8A';
    ctx.lineWidth = width + 3.2;
    drawPath();
    ctx.stroke();
    // Bright royal blue mid layer
    ctx.strokeStyle = '#1D4ED8';
    ctx.lineWidth = width;
    drawPath();
    ctx.stroke();
    // Crisp white inner weave
    ctx.strokeStyle = '#EFF6FF';
    ctx.lineWidth = width * 0.36;
    drawPath();
    ctx.stroke();
  };

  // Large sweeping outer arch connecting vertical & horizontal edges
  drawRibbon(() => {
    ctx.beginPath();
    ctx.moveTo(16, 94);
    ctx.bezierCurveTo(16, 48, 48, 16, 94, 16);
  }, 8.5);

  // Diagonal interlocking trefoil / knot petals
  drawRibbon(() => {
    ctx.beginPath();
    ctx.moveTo(18, 52);
    ctx.bezierCurveTo(22, 22, 52, 22, 52, 18);
    ctx.bezierCurveTo(60, 44, 44, 60, 18, 52);
  }, 6.5);

  // Inner corner diamond-loop flourish
  drawRibbon(() => {
    ctx.beginPath();
    ctx.moveTo(26, 86);
    ctx.bezierCurveTo(28, 58, 58, 28, 86, 26);
  }, 5.5);

  // Vertical & horizontal side curl scrolls
  drawRibbon(() => {
    ctx.beginPath();
    ctx.moveTo(46, 36);
    ctx.bezierCurveTo(78, 36, 72, 64, 54, 64);
    ctx.bezierCurveTo(36, 64, 36, 78, 36, 46);
  }, 5.2);

  // Corner jewel dot
  ctx.fillStyle = '#1E3A8A';
  ctx.beginPath();
  ctx.arc(24, 24, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#93C5FD';
  ctx.beginPath();
  ctx.arc(24, 24, 2.3, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/**
 * Generates a clean wrapped list of text lines on canvas
 */
function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  words.forEach((word) => {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  });
  if (current) lines.push(current);
  return lines;
}

/**
 * Reusable high-resolution (200 DPI A4 Portrait: 1654 x 2339 px) exporter
 * used by both Admin Quick-Download buttons and Student Portal.
 */
export async function exportOfficialCertificate(
  student: Student,
  course: Course | undefined,
  config: CertificateConfig,
  format: 'png' | 'pdf'
): Promise<string> {
  if (document.fonts && document.fonts.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // proceed gracefully
    }
  }

  const certNo = student.certificateNo || 'JITCTI 0112';
  const courseDisplay = course ? `${course.name} (${course.code})` : 'Computer Applications';
  const durationDisplay = student.certificateDuration || course?.duration || '12 months';
  const gradeDisplay = student.certificateGrade || getShortGradeFromPoints(student.examPoints);
  const issuedYear =
    student.certificateIssuedYear ||
    (student.completionDate ? student.completionDate.slice(0, 4) : String(new Date().getFullYear()));
  const qrValue = config.qrTargetUrl || 'tel:+918961260151';
  const isoBadgeSrc = config.isoBadgeDataUrl || DEFAULT_ISO_BADGE_IMAGE;
  const crestSrc = config.accreditationCrestDataUrl || DEFAULT_SCOTLAND_CREST_IMAGE;

  const canvas = document.createElement('canvas');
  canvas.width = 1654; // A4 @ 200 DPI
  canvas.height = 2339;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize canvas context');
  }

  const W = canvas.width;
  const H = canvas.height;

  // Pure white A4 base
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);

  // If Admin uploaded a custom full background image and chose 'custom' mode
  if (config.templateMode === 'custom' && config.customBackgroundDataUrl) {
    try {
      const bg = await loadImage(config.customBackgroundDataUrl);
      ctx.drawImage(bg, 0, 0, W, H);
    } catch {
      // fall through to classic royal blue frame
    }
  } else {
    // Classic Royal-Blue Gradient Double-Line Outer Frame
    const outerGrad = ctx.createLinearGradient(0, 0, W, H);
    outerGrad.addColorStop(0, '#1D4ED8');
    outerGrad.addColorStop(0.5, '#1E3A8A');
    outerGrad.addColorStop(1, '#2563EB');

    ctx.fillStyle = outerGrad;
    // Left vertical bar
    ctx.fillRect(22, 22, 26, H - 44);
    // Right vertical bar
    ctx.fillRect(W - 48, 22, 26, H - 44);
    // Top horizontal bar
    ctx.fillRect(22, 22, W - 44, 26);
    // Bottom horizontal bar
    ctx.fillRect(22, H - 48, W - 44, 26);

    // Subtle soft blue outer bevel lines
    ctx.strokeStyle = '#60A5FA';
    ctx.lineWidth = 4;
    ctx.strokeRect(58, 58, W - 116, H - 116);

    // Crisp inner hairline border
    ctx.strokeStyle = '#1E3A8A';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(70, 70, W - 140, H - 140);

    // Subtle light blue corner glow wash along edges
    ctx.strokeStyle = 'rgba(59, 130, 246, 0.18)';
    ctx.lineWidth = 10;
    ctx.strokeRect(52, 52, W - 104, H - 104);

    // Draw 4 Ornate Blue-and-White Celtic Corner Motifs
    const cornerSize = 230;
    // Top-Left
    ctx.save();
    ctx.translate(16, 16);
    drawCelticCornerCanvas(ctx, cornerSize);
    ctx.restore();

    // Top-Right
    ctx.save();
    ctx.translate(W - 16, 16);
    ctx.scale(-1, 1);
    drawCelticCornerCanvas(ctx, cornerSize);
    ctx.restore();

    // Bottom-Left
    ctx.save();
    ctx.translate(16, H - 16);
    ctx.scale(1, -1);
    drawCelticCornerCanvas(ctx, cornerSize);
    ctx.restore();

    // Bottom-Right
    ctx.save();
    ctx.translate(W - 16, H - 16);
    ctx.scale(-1, -1);
    drawCelticCornerCanvas(ctx, cornerSize);
    ctx.restore();
  }

  // ----- HEADER: LEFT LOGO + RIGHT BOLD ROYAL-BLUE INSTITUTE NAME -----
  const headerTop = 185;
  try {
    const logo = await loadImage(INSTITUTE_LOGO_IMAGE);
    const maxH = 225;
    const aspect = logo.width > 0 && logo.height > 0 ? logo.width / logo.height : 1;
    const drawW = Math.min(250, maxH * aspect);
    const drawH = drawW / aspect;
    ctx.save();
    ctx.drawImage(logo, 165, headerTop + (maxH - drawH) / 2, drawW, drawH);
    ctx.restore();
  } catch {
    // skip logo if missing
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = '#2A63B8';
  ctx.font = '800 68px "Plus Jakarta Sans", Arial, sans-serif';
  const nameText = (config.instituteName || 'JIT COMPUTER TRAINING INSTITUTE').toUpperCase();
  const titleLines = wrapCanvasText(ctx, nameText, 1020);
  if (titleLines.length === 1) {
    ctx.fillText(titleLines[0], 935, headerTop + 125);
  } else {
    ctx.fillText(titleLines[0], 935, headerTop + 92);
    ctx.fillText(titleLines.slice(1).join(' '), 935, headerTop + 180);
  }

  // Sub-header ISO line & Registered Office address (centered smaller cerulean blue text)
  ctx.textAlign = 'center';
  ctx.fillStyle = '#0284C7';
  ctx.font = '600 28px "DM Sans", Arial, sans-serif';
  ctx.fillText(
    config.isoLine || 'Quality Management System ISO 9001:2015 Certificate No: INQ/WB-46794/0724',
    W / 2,
    492
  );

  ctx.font = '500 26px "DM Sans", Arial, sans-serif';
  const addrLines = wrapCanvasText(
    ctx,
    config.registerOffice ||
      'Register Office : 83/1 Dhara Para Road, Near Tuntepara Math, P.O and P.S, Barasat, Kolkata, West Bengal 700129',
    1320
  );
  addrLines.slice(0, 2).forEach((line, idx) => {
    ctx.fillText(line, W / 2, 540 + idx * 40);
  });

  // ----- CERTIFICATE NUMBER ROW + TOP-RIGHT PASSPORT PHOTO -----
  const certRowY = 700;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#3B7DD8';
  ctx.font = '700 42px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText('Certificate No', 125, certRowY);

  const labelW = ctx.measureText('Certificate No').width;
  ctx.fillStyle = '#0F172A';
  ctx.font = '800 44px "JetBrains Mono", monospace';
  ctx.fillText(certNo, 125 + labelW + 30, certRowY);

  // Passport-size Student Photo Box (top-right)
  const photoX = W - 365;
  const photoY = 640;
  const photoW = 225;
  const photoH = 278;

  ctx.save();
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(photoX, photoY, photoW, photoH);
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 3;
  ctx.strokeRect(photoX, photoY, photoW, photoH);

  if (student.photoDataUrl) {
    try {
      const pImg = await loadImage(student.photoDataUrl);
      // Cover-crop cleanly inside passport frame
      const imgAspect = pImg.width / pImg.height;
      const boxAspect = photoW / photoH;
      let sx = 0;
      let sy = 0;
      let sw = pImg.width;
      let sh = pImg.height;
      if (imgAspect > boxAspect) {
        sw = pImg.height * boxAspect;
        sx = (pImg.width - sw) / 2;
      } else {
        sh = pImg.width / boxAspect;
        sy = (pImg.height - sh) / 2;
      }
      ctx.drawImage(pImg, sx, sy, sw, sh, photoX + 2, photoY + 2, photoW - 4, photoH - 4);
    } catch {
      ctx.fillStyle = '#94A3B8';
      ctx.font = '500 22px "DM Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Photo', photoX + photoW / 2, photoY + photoH / 2 + 8);
    }
  } else {
    // Clean neutral passport frame placeholder
    ctx.fillStyle = '#CBD5E1';
    ctx.beginPath();
    ctx.arc(photoX + photoW / 2, photoY + photoH * 0.38, 36, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(photoX + photoW / 2, photoY + photoH * 0.88, 68, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#64748B';
    ctx.font = '600 18px "DM Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('STUDENT PHOTO', photoX + photoW / 2, photoY + photoH - 18);
  }
  ctx.restore();

  // ----- SCRIPT TITLE: "Certificate" + "OF COURSE COMPLETION" -----
  ctx.textAlign = 'center';
  ctx.fillStyle = '#2A7FC1';
  ctx.font = '188px "Great Vibes", "Playfair Display", Georgia, cursive';
  ctx.fillText('Certificate', W / 2 - 35, 920);

  ctx.fillStyle = '#1D5CA8';
  ctx.font = '700 32px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText('O F   C O U R S E   C O M P L E T I O N', W / 2 - 20, 978);

  // Thin crisp ornamental divider under subtitle
  ctx.strokeStyle = '#93C5FD';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(410, 1005);
  ctx.lineTo(1205, 1005);
  ctx.stroke();

  // ----- DYNAMIC STUDENT BODY FIELDS (Blue labels, bold black values) -----
  const leftMargin = 125;
  const maxBodyRight = W - 125;
  let y = 1115;
  const lineGap = 108;

  // Row 1: This is certified that Mr/Ms [Full Name]
  ctx.textAlign = 'left';
  ctx.fillStyle = '#3B7DD8';
  ctx.font = '500 36px "DM Sans", Arial, sans-serif';
  const l1 = 'This is certified that Mr/Ms';
  ctx.fillText(l1, leftMargin, y);
  const l1W = ctx.measureText(l1).width;
  ctx.fillStyle = '#0F172A';
  ctx.font = '700 54px "Plus Jakarta Sans", Arial, sans-serif';
  const nameFitW = maxBodyRight - (leftMargin + l1W + 28);
  const displayName = student.name || 'Student Name';
  ctx.fillText(displayName, leftMargin + l1W + 28, y, nameFitW);

  // Row 2: Has Successfully Completed The Course [Course Name]
  y += lineGap;
  ctx.fillStyle = '#3B7DD8';
  ctx.font = '500 36px "DM Sans", Arial, sans-serif';
  const l2 = 'Has Successfully Completed The Course';
  ctx.fillText(l2, leftMargin, y);
  const l2W = ctx.measureText(l2).width;
  ctx.fillStyle = '#0F172A';
  ctx.font = '700 44px "Plus Jakarta Sans", Arial, sans-serif';
  const courseFitW = maxBodyRight - (leftMargin + l2W + 28);
  if (ctx.measureText(courseDisplay).width <= courseFitW) {
    ctx.fillText(courseDisplay, leftMargin + l2W + 28, y, courseFitW);
  } else {
    // Wrap gracefully onto next centered line if course name is long
    y += 58;
    ctx.textAlign = 'center';
    ctx.fillText(courseDisplay, W / 2, y, maxBodyRight - leftMargin);
    ctx.textAlign = 'left';
  }

  // Row 3: From our Institute, Duration of [Duration]     Grade [Grade]
  y += lineGap;
  ctx.fillStyle = '#3B7DD8';
  ctx.font = '500 36px "DM Sans", Arial, sans-serif';
  const l3 = 'From our Institute, Duration of';
  ctx.fillText(l3, leftMargin, y);
  const l3W = ctx.measureText(l3).width;

  ctx.fillStyle = '#0F172A';
  ctx.font = '700 42px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText(durationDisplay, leftMargin + l3W + 28, y);

  const gradeX = leftMargin + l3W + Math.max(270, ctx.measureText(durationDisplay).width + 75);
  ctx.fillStyle = '#3B7DD8';
  ctx.font = '500 36px "DM Sans", Arial, sans-serif';
  ctx.fillText('Grade', gradeX, y);
  const gLabelW = ctx.measureText('Grade').width;

  ctx.fillStyle = '#0F172A';
  ctx.font = '800 48px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText(gradeDisplay, gradeX + gLabelW + 28, y);

  // Row 4: Certificate Issued Year [Issued Year]
  y += lineGap;
  ctx.fillStyle = '#3B7DD8';
  ctx.font = '500 36px "DM Sans", Arial, sans-serif';
  const l4 = 'Certificate Issued Year';
  ctx.fillText(l4, leftMargin, y);
  const l4W = ctx.measureText(l4).width;

  ctx.fillStyle = '#0F172A';
  ctx.font = '800 46px "JetBrains Mono", monospace';
  ctx.fillText(issuedYear, leftMargin + l4W + 28, y);

  // ----- CLOSING WISH MESSAGE (Centered Royal Blue) -----
  ctx.textAlign = 'center';
  ctx.fillStyle = '#2A63B8';
  ctx.font = '500 38px "DM Sans", Arial, sans-serif';
  ctx.fillText(
    config.closingLine1 || 'We Are Issuing A Training Certificate By Our Institute',
    W / 2,
    y + 165
  );

  ctx.fillStyle = '#3B7DD8';
  ctx.font = '500 42px "DM Sans", Arial, sans-serif';
  const wishLines = wrapCanvasText(
    ctx,
    config.closingLine2 || 'I wish you all the success, happiness, and BRIGHT FUTURE',
    1020
  );
  wishLines.slice(0, 2).forEach((line, idx) => {
    ctx.fillText(line, W / 2, y + 265 + idx * 62);
  });

  // ----- FOOTER SEALS & SCANNABLE QR CODE ROW -----
  const footerCenterY = 1975;

  // Left: Gold ISO 9001:2015 Certified Badge
  try {
    const isoImg = await loadImage(isoBadgeSrc);
    const size = 285;
    ctx.drawImage(isoImg, 165, footerCenterY - size / 2, size, size);
  } catch {
    // fallback subtle gold circle
    ctx.beginPath();
    ctx.arc(308, footerCenterY, 120, 0, Math.PI * 2);
    ctx.fillStyle = '#D4AF37';
    ctx.fill();
    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText('ISO 9001:2015', 308, footerCenterY + 8);
  }

  // Center: Scannable QR Code + Caption
  try {
    const qrDataUrl = await QRCode.toDataURL(qrValue, {
      margin: 1,
      width: 280,
      color: { dark: '#0F172A', light: '#FFFFFF' },
    });
    const qrImg = await loadImage(qrDataUrl);
    const qrBox = 248;
    const qrX = 490;
    const qrY = footerCenterY - qrBox / 2 - 12;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(qrX - 8, qrY - 8, qrBox + 16, qrBox + 16);
    ctx.strokeStyle = '#1E3A8A';
    ctx.lineWidth = 3;
    ctx.strokeRect(qrX - 8, qrY - 8, qrBox + 16, qrBox + 16);
    ctx.drawImage(qrImg, qrX, qrY, qrBox, qrBox);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#2A63B8';
    ctx.font = '600 22px "DM Sans", Arial, sans-serif';
    ctx.fillText('Scan the Code for contact Us', qrX + qrBox / 2, qrY + qrBox + 42);
  } catch {
    // ignore QR error gracefully
  }

  // Right: Scotland Accredited Services Limited Crest
  try {
    const crestImg = await loadImage(crestSrc);
    const maxW = 395;
    const maxH = 290;
    const ratio = crestImg.width / crestImg.height;
    let drawW = maxW;
    let drawH = drawW / ratio;
    if (drawH > maxH) {
      drawH = maxH;
      drawW = drawH * ratio;
    }
    ctx.drawImage(crestImg, 795, footerCenterY - drawH / 2 - 4, drawW, drawH);
  } catch {
    // optional crest
  }

  // Far Right subtle official director verification label
  ctx.textAlign = 'center';
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(1245, footerCenterY + 78);
  ctx.lineTo(1505, footerCenterY + 78);
  ctx.stroke();
  ctx.fillStyle = '#1E3A8A';
  ctx.font = 'italic 34px "Playfair Display", Georgia, serif';
  ctx.fillText('Authorized Sign', 1375, footerCenterY + 58);
  ctx.fillStyle = '#475569';
  ctx.font = '600 21px "DM Sans", Arial, sans-serif';
  ctx.fillText(config.directorTitle || 'Director & Principal', 1375, footerCenterY + 112);

  // Trigger download as PNG or A4 Portrait PDF
  const fileName = buildCertificateFileName(student.name, certNo, format);
  if (format === 'png') {
    const url = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.download = fileName;
    link.href = url;
    link.click();
  } else {
    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
    });
    const imgData = canvas.toDataURL('image/png');
    pdf.addImage(imgData, 'PNG', 0, 0, 210, 297, undefined, 'FAST');
    pdf.save(fileName);
  }

  return fileName;
}

/**
 * Crisp inline SVG Celtic Corner Motif for the live HTML certificate preview
 */
const CelticCornerSvg: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg
    viewBox="0 0 100 100"
    className={`w-[13%] aspect-square pointer-events-none select-none ${className}`}
    aria-hidden="true"
  >
    <rect x="0" y="0" width="95" height="95" fill="#FFFFFF" />
    <path
      d="M4 96 V4 H96"
      fill="none"
      stroke="#1E3A8A"
      strokeWidth="4.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M11 90 V11 H90"
      fill="none"
      stroke="#2563EB"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Sweeping outer knot arch */}
    <path
      d="M16 94 C16 48, 48 16, 94 16"
      fill="none"
      stroke="#1E3A8A"
      strokeWidth="11.5"
      strokeLinecap="round"
    />
    <path
      d="M16 94 C16 48, 48 16, 94 16"
      fill="none"
      stroke="#1D4ED8"
      strokeWidth="8.5"
      strokeLinecap="round"
    />
    <path
      d="M16 94 C16 48, 48 16, 94 16"
      fill="none"
      stroke="#EFF6FF"
      strokeWidth="3"
      strokeLinecap="round"
    />
    {/* Diagonal interlocking petal */}
    <path
      d="M18 52 C22 22, 52 22, 52 18 C60 44, 44 60, 18 52 Z"
      fill="none"
      stroke="#1E3A8A"
      strokeWidth="9.5"
      strokeLinejoin="round"
    />
    <path
      d="M18 52 C22 22, 52 22, 52 18 C60 44, 44 60, 18 52 Z"
      fill="none"
      stroke="#1D4ED8"
      strokeWidth="6.5"
      strokeLinejoin="round"
    />
    <path
      d="M18 52 C22 22, 52 22, 52 18 C60 44, 44 60, 18 52 Z"
      fill="none"
      stroke="#EFF6FF"
      strokeWidth="2.4"
      strokeLinejoin="round"
    />
    {/* Inner diagonal ribbon */}
    <path
      d="M26 86 C28 58, 58 28, 86 26"
      fill="none"
      stroke="#1E3A8A"
      strokeWidth="8"
      strokeLinecap="round"
    />
    <path
      d="M26 86 C28 58, 58 28, 86 26"
      fill="none"
      stroke="#1D4ED8"
      strokeWidth="5.2"
      strokeLinecap="round"
    />
    <path
      d="M26 86 C28 58, 58 28, 86 26"
      fill="none"
      stroke="#EFF6FF"
      strokeWidth="1.9"
      strokeLinecap="round"
    />
    {/* Scroll loop */}
    <path
      d="M46 36 C78 36, 72 64, 54 64 C36 64, 36 78, 36 46"
      fill="none"
      stroke="#1E3A8A"
      strokeWidth="7.8"
      strokeLinecap="round"
    />
    <path
      d="M46 36 C78 36, 72 64, 54 64 C36 64, 36 78, 36 46"
      fill="none"
      stroke="#1D4ED8"
      strokeWidth="5"
      strokeLinecap="round"
    />
    <path
      d="M46 36 C78 36, 72 64, 54 64 C36 64, 36 78, 36 46"
      fill="none"
      stroke="#EFF6FF"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
    <circle cx="24" cy="24" r="5.5" fill="#1E3A8A" />
    <circle cx="24" cy="24" r="2.3" fill="#93C5FD" />
  </svg>
);

export const CertificateRenderer: React.FC<CertificateRendererProps> = ({
  student,
  course,
  config,
  showActions = true,
  onActionSuccess,
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [busy, setBusy] = useState<'png' | 'pdf' | null>(null);

  const certNo = student.certificateNo || 'JITCTI 0112';
  const courseDisplay = course ? `${course.name} (${course.code})` : 'Computer Applications';
  const durationDisplay = student.certificateDuration || course?.duration || '12 months';
  const gradeDisplay = student.certificateGrade || getShortGradeFromPoints(student.examPoints);
  const issuedYear =
    student.certificateIssuedYear ||
    (student.completionDate ? student.completionDate.slice(0, 4) : String(new Date().getFullYear()));
  const qrValue = config.qrTargetUrl || 'tel:+918961260151';
  const isoBadgeSrc = config.isoBadgeDataUrl || DEFAULT_ISO_BADGE_IMAGE;
  const crestSrc = config.accreditationCrestDataUrl || DEFAULT_SCOTLAND_CREST_IMAGE;

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(qrValue, {
      margin: 1,
      width: 240,
      color: { dark: '#0F172A', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [qrValue]);

  const handleDownload = async (format: 'png' | 'pdf') => {
    setBusy(format);
    try {
      const file = await exportOfficialCertificate(student, course, config, format);
      onActionSuccess?.(`Downloaded ${file}`);
    } catch {
      onActionSuccess?.('Export failed. Please try printing as PDF instead.');
    } finally {
      setBusy(null);
    }
  };

  const handlePrint = () => {
    window.print();
    onActionSuccess?.('Print dialog opened — select A4 Portrait and Save as PDF.');
  };

  return (
    <div className="space-y-4">
      {showActions && (
        <div className="flex flex-wrap items-center justify-between gap-3 no-print">
          <div className="text-xs sm:text-sm text-slate-600">
            Certificate No:{' '}
            <span className="font-mono-num font-bold text-[#0F172A]">{certNo}</span>
            <span className="mx-2 text-slate-300">·</span>
            Issued <span className="font-mono-num font-semibold text-slate-800">{issuedYear}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleDownload('png')}
              disabled={busy !== null}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white bg-[#1E3A8A] hover:bg-[#0F172A] rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
            >
              <Download className="w-4 h-4" />
              {busy === 'png' ? 'Generating PNG...' : 'Download PNG'}
            </button>
            <button
              type="button"
              onClick={() => handleDownload('pdf')}
              disabled={busy !== null}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
            >
              <FileDown className="w-4 h-4" />
              {busy === 'pdf' ? 'Generating PDF...' : 'Download PDF'}
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
            >
              <Printer className="w-4 h-4" />
              Print
            </button>
          </div>
        </div>
      )}

      {/* OFFICIAL PORTRAIT A4 CERTIFICATE PREVIEW */}
      <div
        className="print-only-area relative w-full max-w-[680px] mx-auto aspect-[210/297] bg-white shadow-lg border border-slate-200 overflow-hidden select-none"
        style={{ containerType: 'inline-size' }}
      >
        {/* Custom uploaded full background OR classic Royal Blue double-frame + Celtic corners */}
        {config.templateMode === 'custom' && config.customBackgroundDataUrl ? (
          <img
            src={config.customBackgroundDataUrl}
            alt="Certificate Background"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover"
          />
        ) : (
          <>
            {/* Royal-blue outer frame bars */}
            <div className="absolute inset-[1.3%] border-[10px] sm:border-[12px] border-[#1E3A8A] pointer-events-none" />
            <div className="absolute inset-[3.4%] border-[2px] border-[#60A5FA] pointer-events-none" />
            <div className="absolute inset-[4.2%] border-[1.5px] border-[#1E3A8A] pointer-events-none" />

            {/* Four Ornate Blue-and-White Celtic Corners */}
            <CelticCornerSvg className="absolute top-[0.9%] left-[0.9%]" />
            <CelticCornerSvg className="absolute top-[0.9%] right-[0.9%] -scale-x-100" />
            <CelticCornerSvg className="absolute bottom-[0.9%] left-[0.9%] -scale-y-100" />
            <CelticCornerSvg className="absolute bottom-[0.9%] right-[0.9%] -scale-x-100 -scale-y-100" />
          </>
        )}

        {/* Inner Certificate Content Layer (scaled proportionally to A4 width via cqi) */}
        <div className="relative z-10 h-full w-full flex flex-col px-[8%] pt-[8.2%] pb-[7%] justify-between">
          {/* 1. HEADER: Logo Left + Bold Royal Blue Heading */}
          <div>
            <div className="flex items-center gap-[3.2%]">
              <img
                src={INSTITUTE_LOGO_IMAGE}
                alt="JIT Official Logo"
                referrerPolicy="no-referrer"
                className="w-[17%] aspect-square object-contain shrink-0"
              />
              <h2
                className="flex-1 text-center font-display font-extrabold text-[#2A63B8] uppercase leading-[1.12] tracking-tight"
                style={{ fontSize: '4.1cqi' }}
              >
                {config.instituteName || 'JIT COMPUTER TRAINING INSTITUTE'}
              </h2>
            </div>

            <div className="mt-[2.2%] text-center text-[#0284C7] space-y-[0.7%]">
              <p className="font-semibold leading-snug" style={{ fontSize: '1.78cqi' }}>
                {config.isoLine ||
                  'Quality Management System ISO 9001:2015 Certificate No: INQ/WB-46794/0724'}
              </p>
              <p className="font-medium leading-snug px-[2%]" style={{ fontSize: '1.65cqi' }}>
                {config.registerOffice ||
                  'Register Office : 83/1 Dhara Para Road, Near Tuntepara Math, P.O and P.S, Barasat, Kolkata, West Bengal 700129'}
              </p>
            </div>
          </div>

          {/* 2. CERTIFICATE NO ROW & PASSPORT PHOTO */}
          <div className="flex items-start justify-between gap-[4%] mt-[1.5%]">
            <div className="flex items-baseline flex-wrap gap-x-[2cqi] pt-[3%]">
              <span
                className="font-display font-bold text-[#3B7DD8]"
                style={{ fontSize: '2.55cqi' }}
              >
                Certificate No
              </span>
              <span
                className="font-mono-num font-extrabold text-[#0F172A] tracking-wide"
                style={{ fontSize: '2.65cqi' }}
              >
                {certNo}
              </span>
            </div>

            {/* Passport-size Student Photo Box */}
            <div className="w-[16.5%] aspect-[4/5] border border-slate-400 bg-slate-50 overflow-hidden shrink-0 flex items-center justify-center shadow-xs">
              {student.photoDataUrl ? (
                <img
                  src={student.photoDataUrl}
                  alt={student.name}
                  className="w-full h-full object-cover object-top"
                />
              ) : (
                <div className="flex flex-col items-center justify-center text-slate-400 p-1 text-center">
                  <User className="w-[45%] h-[45%]" />
                  <span className="font-semibold uppercase leading-tight mt-0.5" style={{ fontSize: '1cqi' }}>
                    Photo
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* 3. SCRIPT TITLE: "Certificate" + "OF COURSE COMPLETION" */}
          <div className="text-center -mt-[3%] mb-[1%]">
            <p
              className="font-cert-script text-[#2A7FC1] leading-[0.88]"
              style={{ fontSize: '11.4cqi' }}
            >
              Certificate
            </p>
            <p
              className="font-display font-bold text-[#1D5CA8] tracking-[0.22em] uppercase mt-[0.8%]"
              style={{ fontSize: '1.95cqi' }}
            >
              OF COURSE COMPLETION
            </p>
            <div className="w-[56%] h-[1.5px] bg-[#93C5FD] mx-auto mt-[1.4%]" />
          </div>

          {/* 4. DYNAMIC STUDENT BODY FIELDS */}
          <div className="space-y-[3.2%] text-left" style={{ fontSize: '2.25cqi' }}>
            <div className="flex flex-wrap items-baseline gap-x-[1.6cqi] leading-snug">
              <span className="text-[#3B7DD8] font-medium">This is certified that Mr/Ms</span>
              <span
                className="font-display font-bold text-[#0F172A]"
                style={{ fontSize: '3.2cqi' }}
              >
                {student.name}
              </span>
            </div>

            <div className="flex flex-wrap items-baseline gap-x-[1.6cqi] leading-snug">
              <span className="text-[#3B7DD8] font-medium">
                Has Successfully Completed The Course
              </span>
              <span
                className="font-display font-bold text-[#0F172A]"
                style={{ fontSize: '2.65cqi' }}
              >
                {courseDisplay}
              </span>
            </div>

            <div className="flex flex-wrap items-baseline gap-x-[1.6cqi] leading-snug">
              <span className="text-[#3B7DD8] font-medium">From our Institute, Duration of</span>
              <span
                className="font-display font-bold text-[#0F172A] mr-[2.5cqi]"
                style={{ fontSize: '2.55cqi' }}
              >
                {durationDisplay}
              </span>
              <span className="text-[#3B7DD8] font-medium">Grade</span>
              <span
                className="font-display font-extrabold text-[#0F172A]"
                style={{ fontSize: '2.9cqi' }}
              >
                {gradeDisplay}
              </span>
            </div>

            <div className="flex flex-wrap items-baseline gap-x-[1.6cqi] leading-snug">
              <span className="text-[#3B7DD8] font-medium">Certificate Issued Year</span>
              <span
                className="font-mono-num font-extrabold text-[#0F172A]"
                style={{ fontSize: '2.75cqi' }}
              >
                {issuedYear}
              </span>
            </div>
          </div>

          {/* 5. CLOSING WISH MESSAGE */}
          <div className="text-center space-y-[2%] my-[2%]">
            <p className="text-[#2A63B8] font-medium" style={{ fontSize: '2.3cqi' }}>
              {config.closingLine1 || 'We Are Issuing A Training Certificate By Our Institute'}
            </p>
            <p
              className="text-[#3B7DD8] font-medium leading-[1.38] max-w-[78%] mx-auto"
              style={{ fontSize: '2.55cqi' }}
            >
              {config.closingLine2 || 'I wish you all the success, happiness, and BRIGHT FUTURE'}
            </p>
          </div>

          {/* 6. FOOTER SEALS, SCANNABLE QR CODE & AUTHORIZED SIGN */}
          <div className="flex items-end justify-between gap-[2%] pt-[1%]">
            {/* Left: Gold ISO 9001:2015 Badge */}
            <div className="w-[21%] shrink-0 flex items-center justify-center">
              <img
                src={isoBadgeSrc}
                alt="ISO 9001:2015 Certified"
                referrerPolicy="no-referrer"
                className="w-full h-auto object-contain"
              />
            </div>

            {/* Center: Real Scannable QR Code */}
            <div className="w-[20%] shrink-0 flex flex-col items-center">
              <div className="w-full aspect-square p-[3%] bg-white border-[2px] border-[#1E3A8A]">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt="Scan to contact JIT Computer Training Institute"
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <div className="w-full h-full bg-slate-100" />
                )}
              </div>
              <span
                className="text-[#2A63B8] font-semibold text-center leading-tight mt-[5%] whitespace-nowrap"
                style={{ fontSize: '1.3cqi' }}
              >
                Scan the Code for contact Us
              </span>
            </div>

            {/* Scotland Accredited Services Crest */}
            <div className="w-[27%] shrink-0 flex items-center justify-center">
              <img
                src={crestSrc}
                alt="Scotland Accredited Services Limited"
                referrerPolicy="no-referrer"
                className="w-full h-auto object-contain"
              />
            </div>

            {/* Authorized Sign */}
            <div className="w-[22%] shrink-0 text-center pb-[1%]">
              <p
                className="font-cert-serif italic text-[#1E3A8A] leading-none pb-[4%] border-b border-slate-400"
                style={{ fontSize: '2.1cqi' }}
              >
                Authorized Sign
              </p>
              <p
                className="text-slate-600 font-semibold mt-[4%] truncate"
                style={{ fontSize: '1.3cqi' }}
              >
                {config.directorTitle || 'Director & Principal'}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
