import { SavedPlant } from "../types";
import {
  classifyLightNeed,
  getPetSafetyInfo,
  getPlantPersonality,
  LIGHT_BUCKET_LABELS,
  resolvePlantRoom,
} from "./plantFun";

export type ReportCardFormat = "story" | "square";

function loadImageWithCorsFallback(src: string): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);

  const tryLoad = (url: string, withCors: boolean) =>
    new Promise<HTMLImageElement | null>((resolve) => {
      const img = new Image();
      if (withCors) img.crossOrigin = "anonymous";
      img.referrerPolicy = "no-referrer";
      const timer = setTimeout(() => resolve(null), 8000);
      img.onload = () => {
        clearTimeout(timer);
        resolve(img);
      };
      img.onerror = () => {
        clearTimeout(timer);
        resolve(null);
      };
      img.src = url;
    });

  if (src.startsWith("data:image/")) {
    return tryLoad(src, false);
  }

  if (src.startsWith("http://") || src.startsWith("https://")) {
    const proxied = `/api/proxy-image?url=${encodeURIComponent(src)}`;
    return tryLoad(proxied, true).then((img) => {
      if (img) return img;
      return tryLoad(src, true);
    });
  }

  return tryLoad(src, true);
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number
) {
  const imgRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
  const boxRatio = w / Math.max(1, h);
  let drawW = w;
  let drawH = h;
  let offsetX = 0;
  let offsetY = 0;

  if (imgRatio > boxRatio) {
    drawH = h;
    drawW = h * imgRatio;
    offsetX = (w - drawW) / 2;
  } else {
    drawW = w;
    drawH = w / imgRatio;
    offsetY = (h - drawH) / 2;
  }
  ctx.drawImage(img, x + offsetX, y + offsetY, drawW, drawH);
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = (text || "").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      if (lines.length === maxLines - 1) {
        let rest = words.slice(i).join(" ");
        while (rest.length > 0 && ctx.measureText(`${rest}…`).width > maxWidth) {
          rest = rest.slice(0, -1).trimEnd();
        }
        lines.push(`${rest}…`);
        return lines;
      }
      current = words[i];
    }
  }
  lines.push(current);
  return lines.slice(0, maxLines);
}

function drawBotanicalFallback(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number
) {
  const grad = ctx.createLinearGradient(x, y, x + w, y + h);
  grad.addColorStop(0, "#143526");
  grad.addColorStop(1, "#0b1e15");
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, w, h);

  // Minimal geometric leaf motif
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.strokeStyle = "rgba(110, 231, 183, 0.35)";
  ctx.fillStyle = "rgba(52, 211, 153, 0.14)";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, -h * 0.24);
  ctx.quadraticCurveTo(w * 0.22, -h * 0.05, 0, h * 0.24);
  ctx.quadraticCurveTo(-w * 0.22, -h * 0.05, 0, -h * 0.24);
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(0, -h * 0.22);
  ctx.lineTo(0, h * 0.22);
  ctx.stroke();
  ctx.restore();
}

export function buildReportCardCaption(plant: SavedPlant): string {
  const personality = getPlantPersonality(plant);
  const pet = getPetSafetyInfo(plant.plantData?.toxicity);
  const room = resolvePlantRoom(plant);
  const streak = typeof plant.wateringStreak === "number" ? plant.wateringStreak : 0;
  const streakPart = streak > 0 ? ` · ${streak}-water streak` : "";
  return `Meet ${plant.nickname} (${plant.plantData?.commonName || "my plant"}) — "${personality.title}"! Living in the ${room}${streakPart} · ${pet.shortLabel}. Tracked with FloraGuide.`;
}

export async function renderPlantReportCard(
  plant: SavedPlant,
  format: ReportCardFormat = "story"
): Promise<{ blob: Blob; dataUrl: string; filename: string }> {
  const isStory = format === "story";
  const width = 1080;
  const height = isStory ? 1920 : 1080;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Could not initialize report card canvas.");
  }

  const healthScore =
    typeof plant.healthScore === "number"
      ? Math.max(0, Math.min(100, Math.round(plant.healthScore)))
      : 90;
  const personality = getPlantPersonality(plant);
  const room = resolvePlantRoom(plant);
  const lightBucket = classifyLightNeed(plant.plantData?.careInstructions?.light?.level);
  const lightLabel = LIGHT_BUCKET_LABELS[lightBucket];
  const petInfo = getPetSafetyInfo(plant.plantData?.toxicity);
  const streak = typeof plant.wateringStreak === "number" ? plant.wateringStreak : 0;
  const bestStreak = typeof plant.bestWateringStreak === "number" ? plant.bestWateringStreak : streak;

  // 1. Background editorial botanical gradient
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, "#0c2218");
  bg.addColorStop(0.55, "#112c20");
  bg.addColorStop(1, "#091711");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle decorative arcs
  ctx.strokeStyle = "rgba(167, 243, 208, 0.08)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(width * 0.92, height * 0.08, isStory ? 340 : 220, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(width * 0.08, height * 0.94, isStory ? 380 : 240, 0, Math.PI * 2);
  ctx.stroke();

  // 2. Outer warm cream report sheet
  const padX = isStory ? 68 : 56;
  const padTop = isStory ? 110 : 54;
  const padBottom = isStory ? 130 : 54;
  const cardW = width - padX * 2;
  const cardH = height - padTop - padBottom;

  drawRoundedRect(ctx, padX, padTop, cardW, cardH, 48);
  ctx.fillStyle = "#faf8f3";
  ctx.fill();

  // Inner subtle border line
  drawRoundedRect(ctx, padX + 18, padTop + 18, cardW - 36, cardH - 36, 36);
  ctx.strokeStyle = "rgba(21, 56, 38, 0.14)";
  ctx.lineWidth = 2;
  ctx.stroke();

  const innerX = padX + 56;
  const innerW = cardW - 112;
  let cursorY = padTop + (isStory ? 68 : 48);

  // 3. Header brand strip
  ctx.fillStyle = "#14532d";
  ctx.font = "700 22px system-ui, -apple-system, sans-serif";
  ctx.fillText("FLORAGUIDE  ·  PLANT REPORT CARD", innerX, cursorY);

  const dateLabel = new Date().toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  ctx.textAlign = "right";
  ctx.fillStyle = "#57534e";
  ctx.font = "600 20px system-ui, -apple-system, sans-serif";
  ctx.fillText(dateLabel.toUpperCase(), innerX + innerW, cursorY);
  ctx.textAlign = "left";

  cursorY += isStory ? 36 : 24;

  // Hairline rule
  ctx.strokeStyle = "#d6d3d1";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(innerX, cursorY);
  ctx.lineTo(innerX + innerW, cursorY);
  ctx.stroke();

  cursorY += isStory ? 44 : 28;

  // 4. Plant Photo Frame
  const photo = await loadImageWithCorsFallback(plant.imageUrl);

  if (isStory) {
    const photoH = 660;
    ctx.save();
    drawRoundedRect(ctx, innerX, cursorY, innerW, photoH, 32);
    ctx.clip();
    if (photo) {
      drawCoverImage(ctx, photo, innerX, cursorY, innerW, photoH);
    } else {
      drawBotanicalFallback(ctx, innerX, cursorY, innerW, photoH);
    }
    ctx.restore();

    // Subtle photo border
    drawRoundedRect(ctx, innerX, cursorY, innerW, photoH, 32);
    ctx.strokeStyle = "rgba(20, 83, 45, 0.2)";
    ctx.lineWidth = 3;
    ctx.stroke();

    // Streak corner badge on photo
    const badgeText = streak > 0 ? `🔥 ${streak}-WATER STREAK` : `EVERY ${plant.wateringIntervalDays || 7} DAYS`;
    ctx.font = "700 22px system-ui, -apple-system, sans-serif";
    const badgeW = ctx.measureText(badgeText).width + 44;
    drawRoundedRect(ctx, innerX + innerW - badgeW - 24, cursorY + 24, badgeW, 54, 27);
    ctx.fillStyle = streak > 0 ? "rgba(180, 83, 9, 0.92)" : "rgba(12, 34, 24, 0.85)";
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.fillText(badgeText, innerX + innerW - badgeW - 2, cursorY + 59);

    cursorY += photoH + 54;

    // 5. Nickname & Species
    ctx.fillStyle = "#1c1917";
    ctx.font = "700 66px Georgia, serif";
    const titleLines = wrapLines(ctx, plant.nickname || plant.plantData?.commonName || "My Plant", innerW, 2);
    for (const line of titleLines) {
      ctx.fillText(line, innerX, cursorY);
      cursorY += 74;
    }

    ctx.fillStyle = "#166534";
    ctx.font = "italic 30px Georgia, serif";
    ctx.fillText(
      plant.plantData?.scientificName || plant.plantData?.commonName || "Houseplant",
      innerX,
      cursorY - 8
    );
    cursorY += 42;

    // 6. Personality Card
    drawRoundedRect(ctx, innerX, cursorY, innerW, 182, 24);
    ctx.fillStyle = "#eef6f0";
    ctx.fill();
    ctx.strokeStyle = "#bbf7d0";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = "#15803d";
    ctx.font = "700 18px system-ui, -apple-system, sans-serif";
    ctx.fillText(`PERSONALITY  ·  ${personality.archetype.toUpperCase()}`, innerX + 32, cursorY + 46);

    ctx.fillStyle = "#14532d";
    ctx.font = "700 36px Georgia, serif";
    ctx.fillText(`“${personality.title}”`, innerX + 32, cursorY + 96);

    ctx.fillStyle = "#44403c";
    ctx.font = "500 24px system-ui, -apple-system, sans-serif";
    const tagLines = wrapLines(ctx, personality.tagline, innerW - 64, 2);
    let tagY = cursorY + 138;
    for (const line of tagLines) {
      ctx.fillText(line, innerX + 32, tagY);
      tagY += 30;
    }

    cursorY += 222;

    // 7. Health Score Bar
    ctx.fillStyle = "#1c1917";
    ctx.font = "700 24px system-ui, -apple-system, sans-serif";
    ctx.fillText("PLANT HEALTH SCORE", innerX, cursorY);
    ctx.textAlign = "right";
    ctx.fillStyle = healthScore >= 75 ? "#15803d" : healthScore >= 50 ? "#b45309" : "#be123c";
    ctx.font = "800 32px system-ui, -apple-system, sans-serif";
    ctx.fillText(`${healthScore}%`, innerX + innerW, cursorY);
    ctx.textAlign = "left";

    cursorY += 22;
    drawRoundedRect(ctx, innerX, cursorY, innerW, 24, 12);
    ctx.fillStyle = "#e7e5e4";
    ctx.fill();

    const fillW = Math.max(24, Math.round((innerW * healthScore) / 100));
    drawRoundedRect(ctx, innerX, cursorY, fillW, 24, 12);
    ctx.fillStyle = healthScore >= 75 ? "#10b981" : healthScore >= 50 ? "#f59e0b" : "#f43f5e";
    ctx.fill();

    cursorY += 66;

    // 8. 2x2 Stats Grid
    const gap = 24;
    const cellW = (innerW - gap) / 2;
    const cellH = 128;
    const stats = [
      { label: "ROOM", value: room, color: "#1c1917" },
      { label: "LIGHT NEED", value: lightLabel, color: "#92400e" },
      {
        label: "PET SAFETY",
        value: petInfo.shortLabel,
        color: petInfo.isPetSafe ? "#166534" : "#be123c",
      },
      {
        label: "BEST STREAK",
        value: bestStreak > 0 ? `${bestStreak} on-time` : "Start today",
        color: "#0f766e",
      },
    ];

    stats.forEach((item, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const sx = innerX + col * (cellW + gap);
      const sy = cursorY + row * (cellH + gap);

      drawRoundedRect(ctx, sx, sy, cellW, cellH, 22);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.strokeStyle = "#e7e5e4";
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = "#78716c";
      ctx.font = "700 18px system-ui, -apple-system, sans-serif";
      ctx.fillText(item.label, sx + 26, sy + 46);

      ctx.fillStyle = item.color;
      ctx.font = "700 32px Georgia, serif";
      ctx.fillText(item.value, sx + 26, sy + 94);
    });

    // Footer signature
    ctx.fillStyle = "#57534e";
    ctx.font = "600 22px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(
      "Tracked with FloraGuide  ·  Your Pocket Plant Companion",
      width / 2,
      padTop + cardH - 46
    );
    ctx.textAlign = "left";
  } else {
    // SQUARE 1080x1080 LAYOUT
    const photoW = 400;
    const photoH = 540;
    ctx.save();
    drawRoundedRect(ctx, innerX, cursorY, photoW, photoH, 28);
    ctx.clip();
    if (photo) {
      drawCoverImage(ctx, photo, innerX, cursorY, photoW, photoH);
    } else {
      drawBotanicalFallback(ctx, innerX, cursorY, photoW, photoH);
    }
    ctx.restore();

    const rightX = innerX + photoW + 44;
    const rightW = innerW - photoW - 44;
    let ry = cursorY + 46;

    ctx.fillStyle = "#1c1917";
    ctx.font = "700 50px Georgia, serif";
    const sqTitles = wrapLines(ctx, plant.nickname || plant.plantData?.commonName || "My Plant", rightW, 2);
    for (const line of sqTitles) {
      ctx.fillText(line, rightX, ry);
      ry += 56;
    }

    ctx.fillStyle = "#166534";
    ctx.font = "italic 25px Georgia, serif";
    ctx.fillText(
      wrapLines(ctx, plant.plantData?.scientificName || "", rightW, 1)[0] || "",
      rightX,
      ry - 6
    );
    ry += 40;

    // Personality Box
    drawRoundedRect(ctx, rightX, ry, rightW, 170, 20);
    ctx.fillStyle = "#eef6f0";
    ctx.fill();
    ctx.strokeStyle = "#bbf7d0";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = "#15803d";
    ctx.font = "700 16px system-ui, -apple-system, sans-serif";
    ctx.fillText(personality.archetype.toUpperCase(), rightX + 24, ry + 38);
    ctx.fillStyle = "#14532d";
    ctx.font = "700 28px Georgia, serif";
    ctx.fillText(`“${personality.title}”`, rightX + 24, ry + 78);
    ctx.fillStyle = "#44403c";
    ctx.font = "500 20px system-ui, -apple-system, sans-serif";
    const sqTag = wrapLines(ctx, personality.tagline, rightW - 48, 2);
    let sy = ry + 114;
    for (const line of sqTag) {
      ctx.fillText(line, rightX + 24, sy);
      sy += 26;
    }
    ry += 206;

    // Health bar
    ctx.fillStyle = "#1c1917";
    ctx.font = "700 20px system-ui, -apple-system, sans-serif";
    ctx.fillText("HEALTH SCORE", rightX, ry);
    ctx.textAlign = "right";
    ctx.fillStyle = healthScore >= 75 ? "#15803d" : healthScore >= 50 ? "#b45309" : "#be123c";
    ctx.font = "800 28px system-ui, -apple-system, sans-serif";
    ctx.fillText(`${healthScore}%`, rightX + rightW, ry);
    ctx.textAlign = "left";
    ry += 16;
    drawRoundedRect(ctx, rightX, ry, rightW, 20, 10);
    ctx.fillStyle = "#e7e5e4";
    ctx.fill();
    drawRoundedRect(
      ctx,
      rightX,
      ry,
      Math.max(20, Math.round((rightW * healthScore) / 100)),
      20,
      10
    );
    ctx.fillStyle = healthScore >= 75 ? "#10b981" : healthScore >= 50 ? "#f59e0b" : "#f43f5e";
    ctx.fill();

    // Bottom 4-col stats strip
    const stripY = cursorY + photoH + 36;
    const colGap = 18;
    const sW = (innerW - colGap * 3) / 4;
    const sqStats = [
      { label: "ROOM", value: room, color: "#1c1917" },
      { label: "LIGHT", value: lightLabel, color: "#92400e" },
      {
        label: "PETS",
        value: petInfo.shortLabel,
        color: petInfo.isPetSafe ? "#166534" : "#be123c",
      },
      {
        label: "STREAK",
        value: streak > 0 ? `${streak} on-time` : "New",
        color: "#b45309",
      },
    ];
    sqStats.forEach((item, i) => {
      const sx = innerX + i * (sW + colGap);
      drawRoundedRect(ctx, sx, stripY, sW, 114, 18);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.strokeStyle = "#e7e5e4";
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = "#78716c";
      ctx.font = "700 15px system-ui, -apple-system, sans-serif";
      ctx.fillText(item.label, sx + 20, stripY + 40);

      ctx.fillStyle = item.color;
      ctx.font = "700 22px Georgia, serif";
      ctx.fillText(wrapLines(ctx, item.value, sW - 36, 1)[0] || item.value, sx + 20, stripY + 82);
    });

    // Footer
    ctx.fillStyle = "#57534e";
    ctx.font = "600 20px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(
      "Tracked with FloraGuide  ·  Your Pocket Plant Companion",
      width / 2,
      padTop + cardH - 42
    );
    ctx.textAlign = "left";
  }

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error("Could not export report card image."));
      },
      "image/png",
      0.95
    );
  });

  const dataUrl = canvas.toDataURL("image/png");
  const safeName = (plant.nickname || "plant")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "plant";
  const filename = `floraguide-${safeName}-${format}.png`;

  return { blob, dataUrl, filename };
}
