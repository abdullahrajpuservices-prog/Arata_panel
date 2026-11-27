export type ShareCardAspect = '16:9' | '1:1';

export interface ShareCardExportInput {
  aspect: ShareCardAspect;
  svgElement: SVGSVGElement;
  playerName: string;
  chartLabel: string;
  compositeScore: number;
  gradeLabel: string;
}

export interface ShareCardExportResult {
  blob: Blob;
  dataUrl: string;
  fileName: string;
  width: number;
  height: number;
}

const CARD_DIMENSIONS: Readonly<Record<ShareCardAspect, { width: number; height: number }>> = {
  '16:9': { width: 1600, height: 900 },
  '1:1': { width: 1080, height: 1080 },
};

const WATERMARK_TEXT = 'Made By @its_blaze7';

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = 'async';
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Failed to load image for export`));
    image.src = src;
  });
}

function imageElementToDataUrl(image: HTMLImageElement): string {
  const offscreen = document.createElement('canvas');
  offscreen.width = image.naturalWidth || 256;
  offscreen.height = image.naturalHeight || 256;
  const ctx = offscreen.getContext('2d');
  if (!ctx) return '';
  ctx.drawImage(image, 0, 0);
  return offscreen.toDataURL('image/png');
}

function serializeSvgToDataUrl(
  svgElement: SVGSVGElement,
  targetWidth: number,
  targetHeight: number,
  logoDataUrl: string,
): string {
  const clone = svgElement.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(targetWidth));
  clone.setAttribute('height', String(targetHeight));
  if (logoDataUrl) {
    for (const imgNode of clone.querySelectorAll('image')) {
      const href = imgNode.getAttribute('href') ?? imgNode.getAttribute('xlink:href') ?? '';
      if (href.startsWith('/brand/')) {
        imgNode.setAttribute('href', logoDataUrl);
      }
    }
  }
  const serialized = new XMLSerializer().serializeToString(clone);
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(serialized)}`;
}

function drawClippedPolygon(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  cut: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + cut, y);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x + w, y + h - cut);
  ctx.lineTo(x + w - cut, y + h);
  ctx.lineTo(x, y + h);
  ctx.lineTo(x, y + cut);
  ctx.closePath();
}

export async function exportShareCardPng({
  aspect,
  svgElement,
  playerName,
  chartLabel,
  compositeScore,
  gradeLabel,
}: ShareCardExportInput): Promise<ShareCardExportResult> {
  const { width, height } = CARD_DIMENSIONS[aspect];
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('2D canvas rendering context is unavailable');
  }

  if ('fonts' in document) {
    await document.fonts.ready;
  }

  ctx.fillStyle = '#0A0A0D';
  ctx.fillRect(0, 0, width, height);

  ctx.save();
  ctx.fillStyle = 'rgba(242, 239, 232, 0.035)';
  const step = 48;
  for (let py = 0; py < height + step; py += step) {
    for (let px = 0; px < width + step; px += step) {
      ctx.beginPath();
      ctx.moveTo(px, py - 18);
      ctx.lineTo(px + 18, py);
      ctx.lineTo(px, py + 18);
      ctx.lineTo(px - 18, py);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();

  ctx.save();
  ctx.fillStyle = '#E3151A';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(aspect === '16:9' ? 460 : 340, 0);
  ctx.lineTo(aspect === '16:9' ? 310 : 210, height);
  ctx.lineTo(0, height);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  const panelX = aspect === '16:9' ? 70 : 52;
  const panelY = aspect === '16:9' ? 54 : 52;
  const panelW = width - panelX * 2;
  const panelH = height - (aspect === '16:9' ? 114 : 114);

  ctx.save();
  ctx.fillStyle = '#E3151A';
  drawClippedPolygon(ctx, panelX + 8, panelY + 8, panelW, panelH, 24);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.fillStyle = '#1C1C22';
  drawClippedPolygon(ctx, panelX, panelY, panelW, panelH, 24);
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#0A0A0D';
  ctx.stroke();
  ctx.restore();

  const logoImage = await loadImage('/brand/arata-mask-256.png');
  const logoSize = aspect === '16:9' ? 96 : 84;
  ctx.drawImage(logoImage, panelX + 36, panelY + 32, logoSize, logoSize);

  ctx.fillStyle = '#FF4A4D';
  ctx.font = '700 18px "Chakra Petch", sans-serif';
  ctx.fillText(
    `ARATA PANEL // ISHIN // ${chartLabel.toUpperCase()}`,
    panelX + logoSize + 56,
    panelY + 58,
  );

  ctx.fillStyle = '#F2EFE8';
  ctx.font = `800 ${aspect === '16:9' ? 66 : 54}px "Big Shoulders Display", sans-serif`;
  ctx.fillText(playerName.toUpperCase(), panelX + logoSize + 56, panelY + 118);

  const badgeW = 240;
  const badgeH = 74;
  const badgeX = panelX + panelW - badgeW - 36;
  const badgeY = panelY + 34;

  ctx.save();
  ctx.fillStyle = '#0A0A0D';
  drawClippedPolygon(ctx, badgeX, badgeY, badgeW, badgeH, 12);
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#FFC400';
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = '#FFC400';
  ctx.font = '700 13px "Chakra Petch", sans-serif';
  ctx.fillText('GRADE PREVIEW', badgeX + 18, badgeY + 26);

  ctx.fillStyle = '#F2EFE8';
  ctx.font = '800 34px "Big Shoulders Display", sans-serif';
  ctx.fillText(`${gradeLabel}  //  ${compositeScore.toFixed(1)}%`, badgeX + 18, badgeY + 60);

  const chartBoxX = panelX + 44;
  const chartBoxY = panelY + 148;
  const chartBoxW = panelW - 88;
  const chartBoxH = panelH - 180;

  const rect = svgElement.getBoundingClientRect();
  const sourceW = Math.max(320, Math.round(rect.width) || 640);
  const sourceH = Math.max(240, Math.round(rect.height) || 480);
  const scale = Math.min(chartBoxW / sourceW, chartBoxH / sourceH);
  const drawW = Math.round(sourceW * scale);
  const drawH = Math.round(sourceH * scale);
  const drawX = chartBoxX + Math.round((chartBoxW - drawW) / 2);
  const drawY = chartBoxY + Math.round((chartBoxH - drawH) / 2);

  const svgUrl = serializeSvgToDataUrl(svgElement, drawW, drawH, imageElementToDataUrl(logoImage));
  const chartImage = await loadImage(svgUrl);
  ctx.drawImage(chartImage, drawX, drawY, drawW, drawH);

  ctx.fillStyle = 'rgba(201, 201, 206, 0.72)';
  ctx.font = '600 16px "Chakra Petch", sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(WATERMARK_TEXT, width - 26, height - 20);

  const dataUrl = canvas.toDataURL('image/png');
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((result) => {
      if (result) resolve(result);
      else reject(new Error('Canvas PNG export produced an empty blob'));
    }, 'image/png');
  });

  const safeSlug =
    playerName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'arata';

  return {
    blob,
    dataUrl,
    fileName: `arata-${safeSlug}-${aspect.replace(':', 'x')}.png`,
    width,
    height,
  };
}

export function triggerPngDownload(dataUrl: string, fileName: string): void {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = fileName;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
