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
        const data = docSnap.data();
        plants.push({
          id: data.id,
          nickname: data.nickname,
          plantData: data.plantData,
          imageUrl: data.imageUrl,
          dateAdded: data.dateAdded,
          lastWateredDate: data.lastWateredDate,
          wateringIntervalDays: data.wateringIntervalDays,
          lastFertilizedDate: data.lastFertilizedDate,
          fertilizingIntervalDays: data.fertilizingIntervalDays,
          location: data.location || "Indoor",
          notes: data.notes,
          healthScore: data.healthScore,
          growthLogs: data.growthLogs || [],
        });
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
        const data = docSnap.data();
        plants.push({
          id: data.id,
          nickname: data.nickname,
          plantData: data.plantData,
          imageUrl: data.imageUrl,
          dateAdded: data.dateAdded || new Date().toISOString(),
          lastWateredDate: data.lastWateredDate || new Date().toISOString(),
          wateringIntervalDays: data.wateringIntervalDays || 7,
          location: data.location || "Indoor",
          healthScore: data.healthScore || 90,
          growthLogs: data.growthLogs || [],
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
    const payload = {
      id: plant.id,
      userId,
      nickname: plant.nickname,
      imageUrl: plant.imageUrl,
      dateAdded: plant.dateAdded,
      lastWateredDate: plant.lastWateredDate,
      wateringIntervalDays: plant.wateringIntervalDays,
      ...(plant.lastFertilizedDate && { lastFertilizedDate: plant.lastFertilizedDate }),
      ...(typeof plant.fertilizingIntervalDays === "number" && {
        fertilizingIntervalDays: plant.fertilizingIntervalDays,
      }),
      location: plant.location || "Indoor",
      ...(plant.notes && { notes: plant.notes }),
      ...(typeof plant.healthScore === "number" && { healthScore: plant.healthScore }),
      plantData: plant.plantData,
      growthLogs: plant.growthLogs || [],
    };

    await setDoc(plantDocRef, payload);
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
    id: plant.id,
    userId,
    nickname: plant.nickname,
    imageUrl: plant.imageUrl,
    plantData: plant.plantData,
    dateAdded: plant.dateAdded,
    lastWateredDate: plant.lastWateredDate,
    wateringIntervalDays: plant.wateringIntervalDays,
    location: plant.location || "Indoor",
    healthScore: plant.healthScore || 90,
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
  batch.set(plantDocRef, {
    id: plant.id,
    userId,
    nickname: plant.nickname,
    imageUrl: plant.imageUrl,
    plantData: plant.plantData,
    dateAdded: plant.dateAdded,
    lastWateredDate: plant.lastWateredDate,
    wateringIntervalDays: plant.wateringIntervalDays,
    location: plant.location || "Indoor",
    healthScore: plant.healthScore || 90,
    growthLogs: plant.growthLogs || [],
  });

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
    batch.set(plantDocRef, {
      id: plant.id,
      userId,
      nickname: plant.nickname,
      imageUrl: plant.imageUrl,
      dateAdded: plant.dateAdded,
      lastWateredDate: plant.lastWateredDate,
      wateringIntervalDays: plant.wateringIntervalDays,
      ...(plant.lastFertilizedDate && { lastFertilizedDate: plant.lastFertilizedDate }),
      ...(typeof plant.fertilizingIntervalDays === "number" && {
        fertilizingIntervalDays: plant.fertilizingIntervalDays,
      }),
      location: plant.location || "Indoor",
      ...(plant.notes && { notes: plant.notes }),
      ...(typeof plant.healthScore === "number" && { healthScore: plant.healthScore }),
      plantData: plant.plantData,
      growthLogs: plant.growthLogs || [],
    });
  });

  try {
    await batch.commit();
  } catch (error) {
    console.error("Error migrating local plants to Firestore:", error);
    handleFirestoreError(error, OperationType.WRITE, `users/${userId}/plants`);
  }
}
