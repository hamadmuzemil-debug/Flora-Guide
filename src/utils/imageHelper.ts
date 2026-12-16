/**
 * Helper to convert a File or Blob to a base64 string
 */
export async function fileToBase64(file: File | Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      if (typeof result === "string") {
        resolve(result);
      } else {
        reject(new Error("Failed to convert file to base64 string."));
      }
    };
    reader.onerror = (error) => reject(error);
    reader.readAsDataURL(file);
  });
}

/**
 * Helper to fetch an image URL (like sample plants) and reliably convert to base64 Data URL
 */
export async function urlToBase64(imageUrl: string): Promise<string> {
  if (!imageUrl || typeof imageUrl !== "string") {
    throw new Error("No image URL provided.");
  }

  if (imageUrl.startsWith("data:image/")) {
    return imageUrl;
  }

  let directErrorDetails: string | null = null;

  // 1. Attempt direct fetch with explicit CORS mode
  try {
    const response = await fetch(imageUrl, {
      method: "GET",
      mode: "cors",
      headers: {
        Accept: "image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8",
      },
    });

    if (!response.ok) {
      throw new Error(`Failed to fetch image: ${response.status}`);
    }

    const contentType = response.headers.get("content-type");
    if (!contentType || !contentType.startsWith("image/")) {
      throw new Error(`Invalid image type: Received ${contentType || "unknown"} instead of an image.`);
    }

    const blob = await response.blob();
    return await fileToBase64(blob);
  } catch (err: any) {
    directErrorDetails = err?.message || "CORS or Network failure";
    console.warn(`[Flora Guide] Direct fetch failed for ${imageUrl}:`, err);
  }

  // 2. Fallback: Fetch via server-side proxy to bypass browser-level CORS/hotlinking restrictions
  try {
    const proxyUrl = `/api/proxy-image?url=${encodeURIComponent(imageUrl)}`;
    const proxyResponse = await fetch(proxyUrl, { method: "GET" });

    if (!proxyResponse.ok) {
      throw new Error(`Failed to fetch image: ${proxyResponse.status}`);
    }

    const contentType = proxyResponse.headers.get("content-type");
    if (!contentType || !contentType.startsWith("image/")) {
      throw new Error(`Invalid image type: Received ${contentType || "unknown"} instead of an image.`);
    }

    const blob = await proxyResponse.blob();
    return await fileToBase64(blob);
  } catch (proxyErr: any) {
    console.error(`[Flora Guide Image Error] Complete failure loading ${imageUrl}:`, proxyErr);
    throw new Error(
      proxyErr.message?.startsWith("Failed to fetch") || proxyErr.message?.startsWith("Invalid image type")
        ? proxyErr.message
        : `Could not load sample image. (${proxyErr.message || directErrorDetails || "Network error"})`
    );
  }
}


/**
 * Format date nicely
 */
export function formatDate(dateString: string): string {
  if (!dateString) return "Never";
  const d = new Date(dateString);
  if (isNaN(d.getTime())) return dateString;
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

/**
 * Calculate days until next watering
 */
export function getWateringStatus(lastWateredDate: string, intervalDays: number): {
  daysLeft: number;
  isOverdue: boolean;
  statusText: string;
  badgeColor: string;
} {
  if (!lastWateredDate) {
    return {
      daysLeft: 0,
      isOverdue: true,
      statusText: "Needs Water Today",
      badgeColor: "bg-amber-100 text-amber-800 border-amber-300",
    };
  }

  const last = new Date(lastWateredDate).getTime();
  const nextWater = last + intervalDays * 24 * 60 * 60 * 1000;
  const now = Date.now();
  const diffMs = nextWater - now;
  const daysLeft = Math.ceil(diffMs / (24 * 60 * 60 * 1000));

  if (daysLeft < 0) {
    return {
      daysLeft,
      isOverdue: true,
      statusText: `Overdue by ${Math.abs(daysLeft)} day${Math.abs(daysLeft) === 1 ? "" : "s"}`,
      badgeColor: "bg-rose-100 text-rose-800 border-rose-300",
    };
  } else if (daysLeft === 0) {
    return {
      daysLeft: 0,
      isOverdue: false,
      statusText: "Water Today",
      badgeColor: "bg-amber-100 text-amber-800 border-amber-300",
    };
  } else if (daysLeft === 1) {
    return {
      daysLeft: 1,
      isOverdue: false,
      statusText: "Water Tomorrow",
      badgeColor: "bg-emerald-100 text-emerald-800 border-emerald-300",
    };
  } else {
    return {
      daysLeft,
      isOverdue: false,
      statusText: `Water in ${daysLeft} days`,
      badgeColor: "bg-emerald-50 text-emerald-700 border-emerald-200",
    };
  }
}

/**
 * Calculate days until next fertilization based on lastFertilizedDate and care profile interval
 */
export function getFertilizingStatus(
  lastFertilizedDate?: string,
  intervalDays: number = 30,
  careInstructionText?: string
): {
  daysLeft: number;
  isDue: boolean;
  isOverdue: boolean;
  statusText: string;
  badgeColor: string;
  fertilizerTip: string;
} {
  const tip = careInstructionText || "Diluted balanced liquid fertilizer";

  if (!lastFertilizedDate) {
    return {
      daysLeft: 0,
      isDue: true,
      isOverdue: true,
      statusText: "Feeding Needed",
      badgeColor: "bg-purple-100 text-purple-900 border-purple-300",
      fertilizerTip: tip,
    };
  }

  const last = new Date(lastFertilizedDate).getTime();
  const nextFeeding = last + intervalDays * 24 * 60 * 60 * 1000;
  const now = Date.now();
  const diffMs = nextFeeding - now;
  const daysLeft = Math.ceil(diffMs / (24 * 60 * 60 * 1000));

  if (daysLeft < 0) {
    return {
      daysLeft,
      isDue: true,
      isOverdue: true,
      statusText: `Feeding Overdue (${Math.abs(daysLeft)}d)`,
      badgeColor: "bg-purple-100 text-purple-950 border-purple-300",
      fertilizerTip: tip,
    };
  } else if (daysLeft === 0) {
    return {
      daysLeft: 0,
      isDue: true,
      isOverdue: false,
      statusText: "Feed Today",
      badgeColor: "bg-purple-100 text-purple-900 border-purple-300",
      fertilizerTip: tip,
    };
  } else if (daysLeft <= 3) {
    return {
      daysLeft,
      isDue: true,
      isOverdue: false,
      statusText: `Feed in ${daysLeft} days`,
      badgeColor: "bg-indigo-100 text-indigo-900 border-indigo-300",
      fertilizerTip: tip,
    };
  } else {
    return {
      daysLeft,
      isDue: false,
      isOverdue: false,
      statusText: `Fed (${daysLeft}d left)`,
      badgeColor: "bg-stone-100 text-stone-700 border-stone-200",
      fertilizerTip: tip,
    };
  }
}
