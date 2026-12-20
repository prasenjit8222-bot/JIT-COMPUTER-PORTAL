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

const AUTHORIZED_SIGNATURE_SRC = '/assets/aistudio/image_a6d81d06.png';
let cachedBlueSignatureDataUrl: string | null = null;

/**
 * Loads the uploaded Director & Principal handwritten signature, strips the white background
 * and tiny bottom-right corner artifact, tight-crops around the ink strokes, upscales smoothly,
 * and recolors strokes to crisp Deep Blue wet-ink (#0b2c86) for screen, print, JPG, and PDF parity.
 */
async function loadBlueInkSignatureDataUrl(): Promise<string> {
  if (cachedBlueSignatureDataUrl) return cachedBlueSignatureDataUrl;
  const img = await loadImage(AUTHORIZED_SIGNATURE_SRC);
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;

  const scanCanvas = document.createElement('canvas');
  scanCanvas.width = w;
  scanCanvas.height = h;
  const scanCtx = scanCanvas.getContext('2d');
  if (!scanCtx) return AUTHORIZED_SIGNATURE_SRC;

  scanCtx.fillStyle = '#FFFFFF';
  scanCtx.fillRect(0, 0, w, h);
  scanCtx.drawImage(img, 0, 0, w, h);
  const srcData = scanCtx.getImageData(0, 0, w, h);
  const px = srcData.data;

  // Mask out the small blue corner artifact and locate exact signature ink bounds
  let minX = w;
  let minY = h;
  let maxX = 0;
  let maxY = 0;
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const i = (y * w + x) * 4;
      const r = px[i];
      const g = px[i + 1];
      const b = px[i + 2];
      // Clear light-blue/lavender corner artifact pixels
      if (b - r > 15 && b > 150) {
        px[i] = 255;
        px[i + 1] = 255;
        px[i + 2] = 255;
        continue;
      }
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      if (luma < 220) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }
  scanCtx.putImageData(srcData, 0, 0);

  if (maxX <= minX || maxY <= minY) return AUTHORIZED_SIGNATURE_SRC;

  const pad = 2;
  const cropX = Math.max(0, minX - pad);
  const cropY = Math.max(0, minY - pad);
  const cropW = Math.min(w - cropX, maxX - minX + 1 + pad * 2);
  const cropH = Math.min(h - cropY, maxY - minY + 1 + pad * 2);

  // Upscale 4x smoothly before luminance-to-alpha deep blue ink recoloring
  const scale = 4;
  const outCanvas = document.createElement('canvas');
  outCanvas.width = cropW * scale;
  outCanvas.height = cropH * scale;
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) return AUTHORIZED_SIGNATURE_SRC;

  outCtx.fillStyle = '#FFFFFF';
  outCtx.fillRect(0, 0, outCanvas.width, outCanvas.height);
  outCtx.imageSmoothingEnabled = true;
  outCtx.imageSmoothingQuality = 'high';
  outCtx.drawImage(scanCanvas, cropX, cropY, cropW, cropH, 0, 0, outCanvas.width, outCanvas.height);

  const outData = outCtx.getImageData(0, 0, outCanvas.width, outCanvas.height);
  const op = outData.data;
  // Target Deep Blue ink: #0b2c86 (RGB 11, 44, 134)
  for (let i = 0; i < op.length; i += 4) {
    const luma = 0.299 * op[i] + 0.587 * op[i + 1] + 0.114 * op[i + 2];
    if (luma >= 232) {
      op[i + 3] = 0;
    } else {
      const strength = Math.min(1, Math.max(0, (232 - luma) / 135));
      const alpha = Math.round(Math.pow(strength, 0.78) * 255);
      op[i] = 11;
      op[i + 1] = 44;
      op[i + 2] = 134;
      op[i + 3] = alpha;
    }
  }
  outCtx.putImageData(outData, 0, 0);

  cachedBlueSignatureDataUrl = outCanvas.toDataURL('image/png');
  return cachedBlueSignatureDataUrl;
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

  // Outer deep royal navy corner bracket accent
  ctx.strokeStyle = '#0A2E7A';
  ctx.lineWidth = 4.6;
  ctx.beginPath();
  ctx.moveTo(4, 96);
  ctx.lineTo(4, 4);
  ctx.lineTo(96, 4);
  ctx.stroke();

  // Inner thin gold accent hairline
  ctx.strokeStyle = '#C59B27';
  ctx.lineWidth = 1.9;
  ctx.beginPath();
  ctx.moveTo(11.5, 90);
  ctx.lineTo(11.5, 11.5);
  ctx.lineTo(90, 11.5);
  ctx.stroke();

  // Woven Celtic corner loops (deep royal navy-blue ribbon)
  const drawRibbon = (drawPath: () => void, width = 9.5) => {
    ctx.strokeStyle = '#0A2E7A';
    ctx.lineWidth = width + 3.4;
    drawPath();
    ctx.stroke();
    ctx.strokeStyle = '#1E40AF';
    ctx.lineWidth = width;
    drawPath();
    ctx.stroke();
    ctx.strokeStyle = '#EFF6FF';
    ctx.lineWidth = width * 0.34;
    drawPath();
    ctx.stroke();
  };

  drawRibbon(() => {
    ctx.beginPath();
    ctx.moveTo(16, 94);
    ctx.bezierCurveTo(16, 48, 48, 16, 94, 16);
  }, 8.5);

  drawRibbon(() => {
    ctx.beginPath();
    ctx.moveTo(18, 52);
    ctx.bezierCurveTo(22, 22, 52, 22, 52, 18);
    ctx.bezierCurveTo(60, 44, 44, 60, 18, 52);
  }, 6.5);

  drawRibbon(() => {
    ctx.beginPath();
    ctx.moveTo(26, 86);
    ctx.bezierCurveTo(28, 58, 58, 28, 86, 26);
  }, 5.5);

  drawRibbon(() => {
    ctx.beginPath();
    ctx.moveTo(46, 36);
    ctx.bezierCurveTo(78, 36, 72, 64, 54, 64);
    ctx.bezierCurveTo(36, 64, 36, 78, 36, 46);
  }, 5.2);

  // Corner jewel dot with gold accent
  ctx.fillStyle = '#0A2E7A';
  ctx.beginPath();
  ctx.arc(24, 24, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#C59B27';
  ctx.beginPath();
  ctx.arc(24, 24, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FEF3C7';
  ctx.beginPath();
  ctx.arc(23, 23, 1.1, 0, Math.PI * 2);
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
 * Reusable exact 300 DPI A4 Portrait (2480 x 3508 px) exporter
 * Exports razor-sharp JPEG (.jpg, quality 0.98) or A4 Portrait PDF.
 */
export async function exportOfficialCertificate(
  student: Student,
  course: Course | undefined,
  config: CertificateConfig,
  format: 'jpg' | 'pdf' = 'jpg'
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

  // Exact A4 Portrait dimensions @ 300 DPI (210mm x 297mm)
  const OUT_W = 2480;
  const OUT_H = 3508;
  const W = 1654;
  const H = 2339;

  const canvas = document.createElement('canvas');
  canvas.width = OUT_W;
  canvas.height = OUT_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize canvas context');
  }

  // Guarantee solid pure white base (zero transparent/black JPEG artifacts)
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, OUT_W, OUT_H);

  // High-precision coordinate scale from design space (1654x2339) to exact 300 DPI (2480x3508)
  ctx.scale(OUT_W / W, OUT_H / H);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // Subtle premium white-to-cool-ivory radial sheen inside certificate frame
  const bgSheen = ctx.createRadialGradient(W / 2, H * 0.48, 120, W / 2, H * 0.5, H * 0.65);
  bgSheen.addColorStop(0, '#FFFFFF');
  bgSheen.addColorStop(0.68, '#FFFFFF');
  bgSheen.addColorStop(1, '#F8FAFC');
  ctx.fillStyle = bgSheen;
  ctx.fillRect(0, 0, W, H);

  // Deep Royal Navy-Blue Gradient Double-Line Outer Frame (#0A2E7A to #1E40AF)
  const outerGrad = ctx.createLinearGradient(0, 0, W, H);
  outerGrad.addColorStop(0, '#0A2E7A');
  outerGrad.addColorStop(0.5, '#1E40AF');
  outerGrad.addColorStop(1, '#0A2E7A');

  ctx.fillStyle = outerGrad;
  // Left vertical bar
  ctx.fillRect(20, 20, 28, H - 40);
  // Right vertical bar
  ctx.fillRect(W - 48, 20, 28, H - 40);
  // Top horizontal bar
  ctx.fillRect(20, 20, W - 40, 28);
  // Bottom horizontal bar
  ctx.fillRect(20, H - 48, W - 40, 28);

  // Subtle outer bevel shadow line
  ctx.strokeStyle = 'rgba(10, 46, 122, 0.2)';
  ctx.lineWidth = 6;
  ctx.strokeRect(52, 52, W - 104, H - 104);

  // Crisp inner gold accent hairline (#C59B27) just inside the deep royal blue border
  ctx.strokeStyle = '#C59B27';
  ctx.lineWidth = 3;
  ctx.strokeRect(60, 60, W - 120, H - 120);

  // Crisp deep navy inner framing line
  ctx.strokeStyle = '#0A2E7A';
  ctx.lineWidth = 2.4;
  ctx.strokeRect(72, 72, W - 144, H - 144);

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

  // ----- HEADER: LEFT LOGO + RIGHT BOLD ROYAL-BLUE INSTITUTE NAME -----
  const headerTop = 185;
  try {
    const logo = await loadImage(INSTITUTE_LOGO_IMAGE);
    const logoSize = 216;
    const logoCx = 165 + logoSize / 2;
    const logoCy = headerTop + logoSize / 2;
    ctx.save();
    ctx.beginPath();
    ctx.arc(logoCx, logoCy, logoSize / 2, 0, Math.PI * 2);
    ctx.closePath();
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.clip();
    const aspect = logo.width > 0 && logo.height > 0 ? logo.width / logo.height : 1;
    let drawW = logoSize;
    let drawH = logoSize;
    if (aspect > 1) {
      drawH = logoSize / aspect;
    } else {
      drawW = logoSize * aspect;
    }
    ctx.drawImage(logo, logoCx - drawW / 2, logoCy - drawH / 2, drawW, drawH);
    ctx.restore();
    ctx.save();
    ctx.strokeStyle = '#0A2E7A';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.arc(logoCx, logoCy, logoSize / 2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#C59B27';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(logoCx, logoCy, logoSize / 2 + 5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  } catch {
    // skip logo if missing
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = '#0A2E7A';
  ctx.font = '800 68px "Plus Jakarta Sans", Arial, sans-serif';
  const nameText = (config.instituteName || 'JIT COMPUTER TRAINING INSTITUTE').toUpperCase();
  const titleLines = wrapCanvasText(ctx, nameText, 1020);
  if (titleLines.length === 1) {
    ctx.fillText(titleLines[0], 935, headerTop + 125);
  } else {
    ctx.fillText(titleLines[0], 935, headerTop + 92);
    ctx.fillText(titleLines.slice(1).join(' '), 935, headerTop + 180);
  }

  // Sub-header ISO line & Registered Office address
  ctx.textAlign = 'center';
  ctx.fillStyle = '#1E40AF';
  ctx.font = '600 28px "DM Sans", Arial, sans-serif';
  ctx.fillText(
    config.isoLine || 'Quality Management System ISO 9001:2015 Certificate No: INQ/WB-46794/0724',
    W / 2,
    492
  );

  ctx.fillStyle = '#1E3A8A';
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
  const certRowY = 695;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#1D4ED8';
  ctx.font = '700 42px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText('Certificate No', 125, certRowY);

  const labelW = ctx.measureText('Certificate No').width;
  ctx.fillStyle = '#0F172A';
  ctx.font = '800 46px "JetBrains Mono", monospace';
  ctx.fillText(certNo, 125 + labelW + 30, certRowY);

  // Passport-size Student Photo Box (top-right, cleanly above title row)
  const photoX = W - 365;
  const photoY = 615;
  const photoW = 216;
  const photoH = 265;

  ctx.save();
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(photoX, photoY, photoW, photoH);
  ctx.strokeStyle = '#0A2E7A';
  ctx.lineWidth = 3.2;
  ctx.strokeRect(photoX, photoY, photoW, photoH);
  ctx.strokeStyle = '#C59B27';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(photoX - 4, photoY - 4, photoW + 8, photoH + 8);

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

  // ----- SCRIPT TITLE: "Certificate" + "OF COURSE COMPLETION" (strictly below photo row) -----
  ctx.textAlign = 'center';
  ctx.fillStyle = '#1E40AF';
  ctx.font = '184px "Great Vibes", "Playfair Display", Georgia, cursive';
  ctx.fillText('Certificate', W / 2, 1020);

  ctx.fillStyle = '#0A2E7A';
  ctx.font = '800 32px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText('O F   C O U R S E   C O M P L E T I O N', W / 2, 1082);

  // Crisp gold-accent ornamental divider under subtitle
  ctx.strokeStyle = '#C59B27';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(410, 1110);
  ctx.lineTo(1244, 1110);
  ctx.stroke();

  // ----- DYNAMIC STUDENT BODY FIELDS (Rich royal blue labels, jet-black bold values) -----
  const leftMargin = 125;
  const maxBodyRight = W - 125;
  let y = 1205;
  const lineGap = 98;

  // Row 1: This is certified that Mr/Ms [Full Name]
  ctx.textAlign = 'left';
  ctx.fillStyle = '#1D4ED8';
  ctx.font = '600 36px "DM Sans", Arial, sans-serif';
  const l1 = 'This is certified that Mr/Ms';
  ctx.fillText(l1, leftMargin, y);
  const l1W = ctx.measureText(l1).width;
  ctx.fillStyle = '#0F172A';
  ctx.font = '800 54px "Plus Jakarta Sans", Arial, sans-serif';
  const nameFitW = maxBodyRight - (leftMargin + l1W + 28);
  const displayName = student.name || 'Student Name';
  ctx.fillText(displayName, leftMargin + l1W + 28, y, nameFitW);

  // Row 2: Has Successfully Completed The Course [Course Name]
  y += lineGap;
  ctx.fillStyle = '#1D4ED8';
  ctx.font = '600 36px "DM Sans", Arial, sans-serif';
  const l2 = 'Has Successfully Completed The Course';
  ctx.fillText(l2, leftMargin, y);
  const l2W = ctx.measureText(l2).width;
  ctx.fillStyle = '#0F172A';
  ctx.font = '800 44px "Plus Jakarta Sans", Arial, sans-serif';
  const courseFitW = maxBodyRight - (leftMargin + l2W + 28);
  if (ctx.measureText(courseDisplay).width <= courseFitW) {
    ctx.fillText(courseDisplay, leftMargin + l2W + 28, y, courseFitW);
  } else {
    y += 58;
    ctx.textAlign = 'center';
    ctx.fillText(courseDisplay, W / 2, y, maxBodyRight - leftMargin);
    ctx.textAlign = 'left';
  }

  // Row 3: From our Institute, Duration of [Duration]     Grade [Grade]
  y += lineGap;
  ctx.fillStyle = '#1D4ED8';
  ctx.font = '600 36px "DM Sans", Arial, sans-serif';
  const l3 = 'From our Institute, Duration of';
  ctx.fillText(l3, leftMargin, y);
  const l3W = ctx.measureText(l3).width;

  ctx.fillStyle = '#0F172A';
  ctx.font = '800 43px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText(durationDisplay, leftMargin + l3W + 28, y);

  const gradeX = leftMargin + l3W + Math.max(270, ctx.measureText(durationDisplay).width + 75);
  ctx.fillStyle = '#1D4ED8';
  ctx.font = '600 36px "DM Sans", Arial, sans-serif';
  ctx.fillText('Grade', gradeX, y);
  const gLabelW = ctx.measureText('Grade').width;

  ctx.fillStyle = '#0F172A';
  ctx.font = '800 48px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText(gradeDisplay, gradeX + gLabelW + 28, y);

  // Row 4: Certificate Issued Year [Issued Year]
  y += lineGap;
  ctx.fillStyle = '#1D4ED8';
  ctx.font = '600 36px "DM Sans", Arial, sans-serif';
  const l4 = 'Certificate Issued Year';
  ctx.fillText(l4, leftMargin, y);
  const l4W = ctx.measureText(l4).width;

  ctx.fillStyle = '#0F172A';
  ctx.font = '800 48px "JetBrains Mono", monospace';
  ctx.fillText(issuedYear, leftMargin + l4W + 28, y);

  // ----- CLOSING WISH MESSAGE (High-Contrast Deep Royal Blue) -----
  ctx.textAlign = 'center';
  ctx.fillStyle = '#1E3A8A';
  ctx.font = '600 37px "DM Sans", Arial, sans-serif';
  ctx.fillText(
    config.closingLine1 || 'We Are Issuing A Training Certificate By Our Institute',
    W / 2,
    y + 135
  );

  ctx.fillStyle = '#1D4ED8';
  ctx.font = '600 41px "DM Sans", Arial, sans-serif';
  const wishLines = wrapCanvasText(
    ctx,
    config.closingLine2 || 'I wish you all the success, happiness, and BRIGHT FUTURE',
    1020
  );
  wishLines.slice(0, 2).forEach((line, idx) => {
    ctx.fillText(line, W / 2, y + 215 + idx * 58);
  });

  // ----- BALANCED FOOTER SEALS, SHARP QR CODE & AUTHORIZED SIGN -----
  // Consistent bottom alignment comfortably above the bottom inner border (y = 2267)
  const footerBottomY = 2115;

  // Left: Gold ISO 9001:2015 Certified Badge
  try {
    const isoImg = await loadImage(isoBadgeSrc);
    const size = 258;
    ctx.drawImage(isoImg, 138, footerBottomY - size, size, size);
  } catch {
    ctx.beginPath();
    ctx.arc(267, footerBottomY - 129, 118, 0, Math.PI * 2);
    ctx.fillStyle = '#C59B27';
    ctx.fill();
    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText('ISO 9001:2015', 267, footerBottomY - 121);
  }

  // Center-Left: Sharp Scannable Black-on-White QR Code + Caption
  try {
    const qrDataUrl = await QRCode.toDataURL(qrValue, {
      margin: 1,
      width: 420,
      color: { dark: '#000000', light: '#FFFFFF' },
    });
    const qrImg = await loadImage(qrDataUrl);
    const qrBox = 216;
    const qrX = 468;
    const qrCaptionY = footerBottomY - 6;
    const qrY = qrCaptionY - 34 - qrBox;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(qrX - 8, qrY - 8, qrBox + 16, qrBox + 16);
    ctx.strokeStyle = '#0A2E7A';
    ctx.lineWidth = 3.2;
    ctx.strokeRect(qrX - 8, qrY - 8, qrBox + 16, qrBox + 16);

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(qrImg, qrX, qrY, qrBox, qrBox);
    ctx.restore();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#1E3A8A';
    ctx.font = '700 21px "DM Sans", Arial, sans-serif';
    ctx.fillText('Scan the Code for contact Us', qrX + qrBox / 2, qrCaptionY);
  } catch {
    // ignore QR error gracefully
  }

  // Center-Right: Scotland Accredited Services Limited Crest
  try {
    const crestImg = await loadImage(crestSrc);
    const maxW = 385;
    const maxH = 260;
    const ratio = crestImg.width / crestImg.height;
    let drawW = maxW;
    let drawH = drawW / ratio;
    if (drawH > maxH) {
      drawH = maxH;
      drawW = drawH * ratio;
    }
    ctx.drawImage(crestImg, 770, footerBottomY - drawH - 2, drawW, drawH);
  } catch {
    // optional crest
  }

  // Far Right: Official Authorized Signature (Uploaded handwritten deep-blue ink)
  ctx.textAlign = 'center';
  try {
    const blueSigDataUrl = await loadBlueInkSignatureDataUrl();
    const sigImg = await loadImage(blueSigDataUrl);
    const sigMaxW = 242;
    const sigMaxH = 104;
    const sigRatio = sigImg.width / sigImg.height;
    let sigW = sigMaxW;
    let sigH = sigW / sigRatio;
    if (sigH > sigMaxH) {
      sigH = sigMaxH;
      sigW = sigH * sigRatio;
    }
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(sigImg, 1372 - sigW / 2, footerBottomY - 40 - 6 - sigH, sigW, sigH);
    ctx.restore();
  } catch {
    ctx.fillStyle = '#0B2C86';
    ctx.font = 'italic 36px "Playfair Display", Georgia, serif';
    ctx.fillText('Authorized Sign', 1372, footerBottomY - 62);
  }
  ctx.strokeStyle = '#0A2E7A';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(1235, footerBottomY - 40);
  ctx.lineTo(1508, footerBottomY - 40);
  ctx.stroke();
  ctx.fillStyle = '#1E3A8A';
  ctx.font = '700 21px "DM Sans", Arial, sans-serif';
  ctx.fillText(config.directorTitle || 'Director & Principal', 1372, footerBottomY - 8);

  // Trigger exact 300 DPI JPEG download or A4 Portrait PDF
  const fileName = buildCertificateFileName(student.name, certNo, format);
  const jpegDataUrl = canvas.toDataURL('image/jpeg', 0.98);
  if (format === 'jpg') {
    const link = document.createElement('a');
    link.download = fileName;
    link.href = jpegDataUrl;
    link.click();
  } else {
    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
    });
    pdf.addImage(jpegDataUrl, 'JPEG', 0, 0, 210, 297, undefined, 'FAST');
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
      stroke="#0A2E7A"
      strokeWidth="4.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M11.5 90 V11.5 H90"
      fill="none"
      stroke="#C59B27"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Sweeping outer knot arch */}
    <path
      d="M16 94 C16 48, 48 16, 94 16"
      fill="none"
      stroke="#0A2E7A"
      strokeWidth="11.5"
      strokeLinecap="round"
    />
    <path
      d="M16 94 C16 48, 48 16, 94 16"
      fill="none"
      stroke="#1E40AF"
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
      stroke="#0A2E7A"
      strokeWidth="9.5"
      strokeLinejoin="round"
    />
    <path
      d="M18 52 C22 22, 52 22, 52 18 C60 44, 44 60, 18 52 Z"
      fill="none"
      stroke="#1E40AF"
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
      stroke="#0A2E7A"
      strokeWidth="8"
      strokeLinecap="round"
    />
    <path
      d="M26 86 C28 58, 58 28, 86 26"
      fill="none"
      stroke="#1E40AF"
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
      stroke="#0A2E7A"
      strokeWidth="7.8"
      strokeLinecap="round"
    />
    <path
      d="M46 36 C78 36, 72 64, 54 64 C36 64, 36 78, 36 46"
      fill="none"
      stroke="#1E40AF"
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
    <circle cx="24" cy="24" r="6" fill="#0A2E7A" />
    <circle cx="24" cy="24" r="3.2" fill="#C59B27" />
    <circle cx="23" cy="23" r="1.1" fill="#FEF3C7" />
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
  const [signatureUrl, setSignatureUrl] = useState<string>('');
  const [busy, setBusy] = useState<'jpg' | 'pdf' | null>(null);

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
      width: 360,
      color: { dark: '#000000', light: '#FFFFFF' },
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

  useEffect(() => {
    let active = true;
    loadBlueInkSignatureDataUrl()
      .then((url) => {
        if (active) setSignatureUrl(url);
      })
      .catch(() => {
        if (active) setSignatureUrl('');
      });
    return () => {
      active = false;
    };
  }, []);

  const handleDownload = async (format: 'jpg' | 'pdf') => {
    setBusy(format);
    try {
      const file = await exportOfficialCertificate(student, course, config, format);
      onActionSuccess?.(`Downloaded ${file} (300 DPI A4)`);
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
            <span className="font-mono-num font-bold text-[#0A2E7A]">{certNo}</span>
            <span className="mx-2 text-slate-300">·</span>
            Issued <span className="font-mono-num font-semibold text-slate-800">{issuedYear}</span>
            <span className="mx-2 text-slate-300">·</span>
            <span className="font-mono-num text-xs text-slate-500">A4 300 DPI JPG</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleDownload('jpg')}
              disabled={busy !== null}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#0A2E7A] hover:bg-[#0F172A] rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
            >
              <Download className="w-4 h-4" />
              {busy === 'jpg' ? 'Exporting 300 DPI JPG...' : 'Download Certificate (JPG)'}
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

      {/* OFFICIAL PORTRAIT A4 CERTIFICATE PREVIEW (Deep Royal Navy-Blue + Gold Hairline) */}
      <div
        className="print-only-area relative w-full max-w-[680px] mx-auto aspect-[210/297] bg-white shadow-xl border border-slate-300 overflow-hidden select-none"
        style={{
          containerType: 'inline-size',
          background: 'radial-gradient(circle at 50% 48%, #FFFFFF 0%, #FFFFFF 68%, #F8FAFC 100%)',
        }}
      >
        {/* Deep Royal Navy-Blue outer frame + Gold inner hairline + Navy inner line */}
        <div className="absolute inset-[1.2%] border-[10px] sm:border-[12px] border-[#0A2E7A] pointer-events-none" />
        <div className="absolute inset-[3.4%] border-[1.5px] border-[#C59B27] pointer-events-none" />
        <div className="absolute inset-[4.2%] border-[1.5px] border-[#0A2E7A] pointer-events-none" />

        {/* Four Ornate Deep Royal Navy & Gold Celtic Corners */}
        <CelticCornerSvg className="absolute top-[0.9%] left-[0.9%]" />
        <CelticCornerSvg className="absolute top-[0.9%] right-[0.9%] -scale-x-100" />
        <CelticCornerSvg className="absolute bottom-[0.9%] left-[0.9%] -scale-y-100" />
        <CelticCornerSvg className="absolute bottom-[0.9%] right-[0.9%] -scale-x-100 -scale-y-100" />

        {/* Inner Certificate Content Layer (scaled proportionally to A4 width via cqi) */}
        <div className="relative z-10 h-full w-full flex flex-col px-[8%] pt-[8.2%] pb-[7.2%] justify-between">
          {/* 1. HEADER: Circular Logo Left + Deep Royal Navy Heading */}
          <div>
            <div className="flex items-center gap-[3.2%]">
              <div className="w-[17%] aspect-square rounded-full bg-white ring-2 ring-[#0A2E7A] ring-offset-2 ring-offset-[#FEF3C7] overflow-hidden shrink-0 flex items-center justify-center p-[1%]">
                <img
                  src={INSTITUTE_LOGO_IMAGE}
                  alt="JIT Official Logo"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain rounded-full"
                />
              </div>
              <h2
                className="flex-1 text-center font-display font-extrabold text-[#0A2E7A] uppercase leading-[1.12] tracking-tight"
                style={{ fontSize: '4.1cqi' }}
              >
                {config.instituteName || 'JIT COMPUTER TRAINING INSTITUTE'}
              </h2>
            </div>

            <div className="mt-[2.2%] text-center space-y-[0.7%]">
              <p className="font-semibold text-[#1E40AF] leading-snug" style={{ fontSize: '1.78cqi' }}>
                {config.isoLine ||
                  'Quality Management System ISO 9001:2015 Certificate No: INQ/WB-46794/0724'}
              </p>
              <p className="font-medium text-[#1E3A8A] leading-snug px-[2%]" style={{ fontSize: '1.65cqi' }}>
                {config.registerOffice ||
                  'Register Office : 83/1 Dhara Para Road, Near Tuntepara Math, P.O and P.S, Barasat, Kolkata, West Bengal 700129'}
              </p>
            </div>
          </div>

          {/* 2. CERTIFICATE NO ROW & PASSPORT PHOTO */}
          <div className="flex items-start justify-between gap-[4%] mt-[1.5%]">
            <div className="flex items-baseline flex-wrap gap-x-[2cqi] pt-[3%]">
              <span
                className="font-display font-bold text-[#1D4ED8]"
                style={{ fontSize: '2.55cqi' }}
              >
                Certificate No
              </span>
              <span
                className="font-mono-num font-extrabold text-[#0F172A] tracking-wide"
                style={{ fontSize: '2.7cqi' }}
              >
                {certNo}
              </span>
            </div>

            {/* Passport-size Student Photo Box */}
            <div className="w-[16.2%] aspect-[4/5] border-2 border-[#0A2E7A] ring-1 ring-[#C59B27] ring-offset-1 bg-slate-50 overflow-hidden shrink-0 flex items-center justify-center shadow-xs">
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
          <div className="text-center my-[1%]">
            <p
              className="font-cert-script text-[#1E40AF] leading-[1.05]"
              style={{ fontSize: '10.6cqi' }}
            >
              Certificate
            </p>
            <p
              className="font-display font-extrabold text-[#0A2E7A] tracking-[0.22em] uppercase mt-[0.6%]"
              style={{ fontSize: '1.85cqi' }}
            >
              OF COURSE COMPLETION
            </p>
            <div className="w-[56%] h-[1.5px] bg-[#C59B27] mx-auto mt-[1.4%]" />
          </div>

          {/* 4. DYNAMIC STUDENT BODY FIELDS (Rich Blue Labels + Crisp Jet-Black Bold Values) */}
          <div className="space-y-[3.2%] text-left" style={{ fontSize: '2.25cqi' }}>
            <div className="flex flex-wrap items-baseline gap-x-[1.6cqi] leading-snug">
              <span className="text-[#1D4ED8] font-semibold">This is certified that Mr/Ms</span>
              <span
                className="font-display font-extrabold text-[#0F172A]"
                style={{ fontSize: '3.2cqi' }}
              >
                {student.name}
              </span>
            </div>

            <div className="flex flex-wrap items-baseline gap-x-[1.6cqi] leading-snug">
              <span className="text-[#1D4ED8] font-semibold">
                Has Successfully Completed The Course
              </span>
              <span
                className="font-display font-extrabold text-[#0F172A]"
                style={{ fontSize: '2.65cqi' }}
              >
                {courseDisplay}
              </span>
            </div>

            <div className="flex flex-wrap items-baseline gap-x-[1.6cqi] leading-snug">
              <span className="text-[#1D4ED8] font-semibold">From our Institute, Duration of</span>
              <span
                className="font-display font-extrabold text-[#0F172A] mr-[2.5cqi]"
                style={{ fontSize: '2.55cqi' }}
              >
                {durationDisplay}
              </span>
              <span className="text-[#1D4ED8] font-semibold">Grade</span>
              <span
                className="font-display font-extrabold text-[#0F172A]"
                style={{ fontSize: '2.9cqi' }}
              >
                {gradeDisplay}
              </span>
            </div>

            <div className="flex flex-wrap items-baseline gap-x-[1.6cqi] leading-snug">
              <span className="text-[#1D4ED8] font-semibold">Certificate Issued Year</span>
              <span
                className="font-mono-num font-extrabold text-[#0F172A]"
                style={{ fontSize: '2.8cqi' }}
              >
                {issuedYear}
              </span>
            </div>
          </div>

          {/* 5. CLOSING WISH MESSAGE (High-Contrast Deep Royal Blue) */}
          <div className="text-center space-y-[2%] my-[2%]">
            <p className="text-[#1E3A8A] font-semibold" style={{ fontSize: '2.3cqi' }}>
              {config.closingLine1 || 'We Are Issuing A Training Certificate By Our Institute'}
            </p>
            <p
              className="text-[#1D4ED8] font-semibold leading-[1.38] max-w-[78%] mx-auto"
              style={{ fontSize: '2.55cqi' }}
            >
              {config.closingLine2 || 'I wish you all the success, happiness, and BRIGHT FUTURE'}
            </p>
          </div>

          {/* 6. BALANCED FOOTER SEALS, SHARP QR CODE & AUTHORIZED SIGN */}
          <div className="flex items-end justify-between gap-[2.2%] pt-[1.5%] pb-[0.5%]">
            {/* Left: Gold ISO 9001:2015 Badge */}
            <div className="w-[20%] shrink-0 flex items-end justify-center">
              <img
                src={isoBadgeSrc}
                alt="ISO 9001:2015 Certified"
                referrerPolicy="no-referrer"
                className="w-full h-auto object-contain"
              />
            </div>

            {/* Center: Sharp Scannable Black-on-White QR Code */}
            <div className="w-[18.5%] shrink-0 flex flex-col items-center">
              <div className="w-full aspect-square p-[3%] bg-white border-[2px] border-[#0A2E7A]">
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
                className="text-[#1E3A8A] font-bold text-center leading-tight mt-[5%] whitespace-nowrap"
                style={{ fontSize: '1.25cqi' }}
              >
                Scan the Code for contact Us
              </span>
            </div>

            {/* Scotland Accredited Services Crest */}
            <div className="w-[26.5%] shrink-0 flex items-end justify-center">
              <img
                src={crestSrc}
                alt="Scotland Accredited Services Limited"
                referrerPolicy="no-referrer"
                className="w-full h-auto object-contain"
              />
            </div>

            {/* Authorized Sign */}
            <div className="w-[22%] shrink-0 text-center pb-[0.5%]">
              <div className="flex items-end justify-center border-b-2 border-[#0A2E7A] pb-[3%] min-h-[42px] h-[5.2cqi] max-h-[58px]">
                <img
                  src={signatureUrl || AUTHORIZED_SIGNATURE_SRC}
                  alt="Director & Principal signature"
                  className="max-h-[52px] h-full w-auto max-w-[92%] object-contain object-bottom mix-blend-multiply select-none"
                />
              </div>
              <p
                className="text-[#1E3A8A] font-bold mt-[4.5%] truncate"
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
