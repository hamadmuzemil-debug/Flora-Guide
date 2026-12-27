import {
  collection,
  doc,
  setDoc,
  deleteDoc,
  onSnapshot,
  writeBatch,
} from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "../firebase";
import { SavedPlant } from "../types";

function buildFirestorePlantPayload(userId: string, plant: SavedPlant) {
  const safeImageUrl =
    typeof plant.imageUrl === "string" && plant.imageUrl.length <= 480_000
      ? plant.imageUrl
      : "";
  return {
    id: plant.id,
    userId,
    nickname: plant.nickname,
    imageUrl: safeImageUrl,
    dateAdded: plant.dateAdded,
    lastWateredDate: plant.lastWateredDate,
    wateringIntervalDays: plant.wateringIntervalDays,
    ...(plant.lastFertilizedDate && { lastFertilizedDate: plant.lastFertilizedDate }),
    ...(typeof plant.fertilizingIntervalDays === "number" && {
      fertilizingIntervalDays: plant.fertilizingIntervalDays,
    }),
    location: plant.location || "Indoor",
    ...(plant.room && { room: plant.room }),
    ...(plant.personality && {
      personality: {
        title: String(plant.personality.title || "").slice(0, 120),
        archetype: String(plant.personality.archetype || "").slice(0, 120),
        tagline: String(plant.personality.tagline || "").slice(0, 280),
        vibe: String(plant.personality.vibe || "").slice(0, 120),
      },
    }),
    ...(typeof plant.wateringStreak === "number" && {
      wateringStreak: Math.max(0, Math.round(plant.wateringStreak)),
    }),
    ...(typeof plant.bestWateringStreak === "number" && {
      bestWateringStreak: Math.max(0, Math.round(plant.bestWateringStreak)),
    }),
    ...(plant.lastOnTimeWateredDate && {
      lastOnTimeWateredDate: plant.lastOnTimeWateredDate,
    }),
    ...(Array.isArray(plant.wateringHistory) && {
      wateringHistory: plant.wateringHistory.slice(-30),
    }),
    ...(plant.notes && { notes: plant.notes }),
    ...(typeof plant.healthScore === "number" && { healthScore: Math.round(plant.healthScore) }),
    plantData: plant.plantData,
    growthLogs: plant.growthLogs || [],
  };
}

function mapDocToSavedPlant(data: Record<string, any>): SavedPlant {
  return {
    id: data.id,
    nickname: data.nickname,
    plantData: data.plantData,
    imageUrl: data.imageUrl,
    dateAdded: data.dateAdded || new Date().toISOString(),
    lastWateredDate: data.lastWateredDate || new Date().toISOString(),
    wateringIntervalDays: data.wateringIntervalDays || 7,
    ...(data.lastFertilizedDate && { lastFertilizedDate: data.lastFertilizedDate }),
    ...(typeof data.fertilizingIntervalDays === "number" && {
      fertilizingIntervalDays: data.fertilizingIntervalDays,
    }),
    location: data.location || "Indoor",
    ...(data.room && { room: data.room }),
    ...(data.personality && { personality: data.personality }),
    ...(typeof data.wateringStreak === "number" && { wateringStreak: data.wateringStreak }),
    ...(typeof data.bestWateringStreak === "number" && {
      bestWateringStreak: data.bestWateringStreak,
    }),
    ...(data.lastOnTimeWateredDate && { lastOnTimeWateredDate: data.lastOnTimeWateredDate }),
    ...(Array.isArray(data.wateringHistory) && { wateringHistory: data.wateringHistory }),
    ...(data.notes && { notes: data.notes }),
    healthScore: data.healthScore,
    growthLogs: data.growthLogs || [],
  };
}

// Subscribe in real-time to user's saved plants in Firestore
export function subscribeToPlants(
  userId: string,
  onUpdate: (plants: SavedPlant[]) => void,
  onError?: (error: unknown) => void
) {
  const path = `users/${userId}/plants`;
  const plantsColRef = collection(db, "users", userId, "plants");

  return onSnapshot(
    plantsColRef,
    (snapshot) => {
      const plants: SavedPlant[] = [];
      snapshot.forEach((docSnap) => {
        plants.push(mapDocToSavedPlant(docSnap.data()));
      });
      // Sort newest first
      plants.sort((a, b) => new Date(b.dateAdded).getTime() - new Date(a.dateAdded).getTime());
      onUpdate(plants);
    },
    (error) => {
      console.error("Error subscribing to plants:", error);
      if (onError) onError(error);
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

// Subscribe in real-time to user's recycled plants
export function subscribeToRecycledPlants(
  userId: string,
  onUpdate: (plants: SavedPlant[]) => void,
  onError?: (error: unknown) => void
) {
  const path = `users/${userId}/recycledPlants`;
  const recycledColRef = collection(db, "users", userId, "recycledPlants");

  return onSnapshot(
    recycledColRef,
    (snapshot) => {
      const plants: SavedPlant[] = [];
      snapshot.forEach((docSnap) => {
        const mapped = mapDocToSavedPlant(docSnap.data());
        plants.push({
          ...mapped,
          healthScore: typeof mapped.healthScore === "number" ? mapped.healthScore : 90,
        });
      });
      onUpdate(plants);
    },
    (error) => {
      console.error("Error subscribing to recycled plants:", error);
      if (onError) onError(error);
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

// Save or add a plant to Firestore
export async function savePlantToFirestore(userId: string, plant: SavedPlant): Promise<void> {
  const path = `users/${userId}/plants/${plant.id}`;
  const plantDocRef = doc(db, "users", userId, "plants", plant.id);

  try {
    await setDoc(plantDocRef, buildFirestorePlantPayload(userId, plant));
  } catch (error) {
    console.error("Error saving plant to Firestore:", error);
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// Update an existing plant in Firestore (e.g. watered, fertilized, growth logged)
export async function updatePlantInFirestore(userId: string, plant: SavedPlant): Promise<void> {
  return savePlantToFirestore(userId, plant);
}

// Move plant to Recycle Bin in Firestore (delete from plants, add to recycledPlants)
export async function deletePlantToRecycleBinInFirestore(
  userId: string,
  plant: SavedPlant
): Promise<void> {
  const batch = writeBatch(db);
  const plantDocRef = doc(db, "users", userId, "plants", plant.id);
  const recycledDocRef = doc(db, "users", userId, "recycledPlants", plant.id);

  batch.delete(plantDocRef);
  batch.set(recycledDocRef, {
    ...buildFirestorePlantPayload(userId, plant),
    deletedAt: new Date().toISOString(),
  });

  try {
    await batch.commit();
  } catch (error) {
    console.error("Error moving plant to recycle bin in Firestore:", error);
    handleFirestoreError(error, OperationType.WRITE, `users/${userId}/recycledPlants/${plant.id}`);
  }
}

// Restore plant from Recycle Bin in Firestore
export async function restorePlantFromRecycleBinInFirestore(
  userId: string,
  plant: SavedPlant
): Promise<void> {
  const batch = writeBatch(db);
  const recycledDocRef = doc(db, "users", userId, "recycledPlants", plant.id);
  const plantDocRef = doc(db, "users", userId, "plants", plant.id);

  batch.delete(recycledDocRef);
  batch.set(plantDocRef, buildFirestorePlantPayload(userId, plant));

  try {
    await batch.commit();
  } catch (error) {
    console.error("Error restoring plant from recycle bin in Firestore:", error);
    handleFirestoreError(error, OperationType.WRITE, `users/${userId}/plants/${plant.id}`);
  }
}

// Permanently delete a plant from Recycle Bin in Firestore
export async function permanentlyDeleteRecycledPlantInFirestore(
  userId: string,
  plantId: string
): Promise<void> {
  const path = `users/${userId}/recycledPlants/${plantId}`;
  const docRef = doc(db, "users", userId, "recycledPlants", plantId);
  try {
    await deleteDoc(docRef);
  } catch (error) {
    console.error("Error permanently deleting recycled plant:", error);
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// Empty the entire recycle bin in Firestore
export async function emptyRecycleBinInFirestore(
  userId: string,
  plantIds: string[]
): Promise<void> {
  if (plantIds.length === 0) return;
  const batch = writeBatch(db);
  plantIds.forEach((id) => {
    const docRef = doc(db, "users", userId, "recycledPlants", id);
    batch.delete(docRef);
  });

  try {
    await batch.commit();
  } catch (error) {
    console.error("Error emptying recycle bin in Firestore:", error);
    handleFirestoreError(error, OperationType.DELETE, `users/${userId}/recycledPlants`);
  }
}

// Batch migrate local plants to Firestore (used when a guest logs in with existing local plants)
export async function batchMigrateLocalPlantsToFirestore(
  userId: string,
  localPlants: SavedPlant[]
): Promise<void> {
  if (localPlants.length === 0) return;
  const batch = writeBatch(db);

  localPlants.forEach((plant) => {
    const plantDocRef = doc(db, "users", userId, "plants", plant.id);
    batch.set(plantDocRef, buildFirestorePlantPayload(userId, plant));
  });

  try {
    await batch.commit();
  } catch (error) {
    console.error("Error migrating local plants to Firestore:", error);
    handleFirestoreError(error, OperationType.WRITE, `users/${userId}/plants`);
  }
}
