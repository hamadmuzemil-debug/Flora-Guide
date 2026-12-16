/**
 * Garden Data Export, Import & Social Sharing Utilities
 * Supports JSON full backups, CSV spreadsheets, clipboard sharing, and native Web Share.
 */

import { SavedPlant } from "../types";

export function exportGardenToJSON(plants: SavedPlant[]): void {
  const exportPayload = {
    version: "1.0",
    appName: "FloraGuide Botanical Journal",
    exportDate: new Date().toISOString(),
    totalPlants: plants.length,
    plants,
  };

  const jsonString = `data:text/json;charset=utf-8,${encodeURIComponent(
    JSON.stringify(exportPayload, null, 2)
  )}`;

  const downloadAnchor = document.createElement("a");
  const dateSuffix = new Date().toISOString().split("T")[0];
  downloadAnchor.setAttribute("href", jsonString);
  downloadAnchor.setAttribute("download", `floraguide-garden-backup-${dateSuffix}.json`);
  document.body.appendChild(downloadAnchor);
  downloadAnchor.click();
  downloadAnchor.remove();
}

export function exportGardenToCSV(plants: SavedPlant[]): void {
  const headers = [
    "Nickname",
    "Scientific Name",
    "Common Name",
    "Family",
    "Location",
    "Watering Interval (Days)",
    "Last Watered",
    "Date Added",
    "Health Score",
    "Care Light",
    "Notes",
  ];

  const rows = plants.map((p) => {
    const sanitize = (str: any) => `"${String(str || "").replace(/"/g, '""')}"`;
    return [
      sanitize(p.nickname),
      sanitize(p.plantData?.scientificName || ""),
      sanitize(p.plantData?.commonName || ""),
      sanitize(p.plantData?.family || ""),
      sanitize(p.location || "Indoor"),
      sanitize(p.wateringIntervalDays || 7),
      sanitize(p.lastWateredDate || ""),
      sanitize(p.dateAdded || ""),
      sanitize(p.healthScore ?? 100),
      sanitize(p.plantData?.careInstructions?.light?.level || "Indirect Light"),
      sanitize(p.notes || ""),
    ].join(",");
  });

  const csvContent = [headers.join(","), ...rows].join("\r\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);

  const downloadAnchor = document.createElement("a");
  const dateSuffix = new Date().toISOString().split("T")[0];
  downloadAnchor.setAttribute("href", url);
  downloadAnchor.setAttribute("download", `floraguide-garden-inventory-${dateSuffix}.csv`);
  document.body.appendChild(downloadAnchor);
  downloadAnchor.click();
  downloadAnchor.remove();
  URL.revokeObjectURL(url);
}

export async function parseGardenJSONFile(file: File): Promise<SavedPlant[]> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        const parsed = JSON.parse(text);

        // Support array directly or object wrapper with plants array
        let plantList: any[] = [];
        if (Array.isArray(parsed)) {
          plantList = parsed;
        } else if (parsed && Array.isArray(parsed.plants)) {
          plantList = parsed.plants;
        } else {
          throw new Error("Invalid garden backup file format.");
        }

        // Validate basic structure
        const validated: SavedPlant[] = plantList.filter(
          (p) => p && typeof p === "object" && (p.nickname || p.plantData?.commonName)
        );

        if (validated.length === 0) {
          throw new Error("No valid botanical records found in the backup file.");
        }

        resolve(validated);
      } catch (err) {
        reject(err);
      }
    };
    reader.onerror = () => reject(new Error("Failed to read file"));
    reader.readAsText(file);
  });
}

export async function sharePlantCareCard(
  plant: SavedPlant
): Promise<{ success: boolean; method: "share" | "clipboard" }> {
  const commonName = plant.plantData?.commonName || plant.nickname;
  const sciName = plant.plantData?.scientificName || "";
  const light = plant.plantData?.careInstructions?.light?.level || "Bright indirect sunlight";
  const water = plant.plantData?.careInstructions?.watering?.frequency || `Every ${plant.wateringIntervalDays} days`;

  const shareText = `🌿 Botanical Care Guide: ${plant.nickname} (${commonName}${sciName ? ` · ${sciName}` : ""})
☀️ Light: ${light}
💧 Watering: ${water}
📍 Location: ${plant.location || "Indoor"}
🪴 Logged with FloraGuide Field Companion`;

  if (typeof navigator !== "undefined" && navigator.share) {
    try {
      await navigator.share({
        title: `FloraGuide · ${plant.nickname}`,
        text: shareText,
        url: window.location.href,
      });
      return { success: true, method: "share" };
    } catch (e: any) {
      if (e?.name === "AbortError") {
        return { success: false, method: "share" };
      }
    }
  }

  // Fallback to Clipboard
  try {
    await navigator.clipboard.writeText(shareText);
    return { success: true, method: "clipboard" };
  } catch (err) {
    return { success: false, method: "clipboard" };
  }
}

export async function shareGardenCollection(
  plants: SavedPlant[]
): Promise<{ success: boolean; method: "share" | "clipboard" }> {
  const count = plants.length;
  const specimens = plants
    .slice(0, 5)
    .map((p) => `• ${p.nickname} (${p.plantData?.commonName || "Specimen"})`)
    .join("\n");

  const text = `🌿 My Living Garden on FloraGuide (${count} specimen${count === 1 ? "" : "s"}):
${specimens}${count > 5 ? `\n...and ${count - 5} more botanical friends.` : ""}

Explore plant identification & botanical rhythms on FloraGuide!`;

  if (typeof navigator !== "undefined" && navigator.share) {
    try {
      await navigator.share({
        title: "My FloraGuide Botanical Garden",
        text,
        url: window.location.href,
      });
      return { success: true, method: "share" };
    } catch (e: any) {
      if (e?.name === "AbortError") {
        return { success: false, method: "share" };
      }
    }
  }

  try {
    await navigator.clipboard.writeText(text);
    return { success: true, method: "clipboard" };
  } catch {
    return { success: false, method: "clipboard" };
  }
}
