import { jsPDF } from "jspdf";
import { PlantData } from "../types";

export const generatePlantCarePdf = (plant: PlantData, imageUrl?: string) => {
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 15;
  const contentWidth = pageWidth - margin * 2;
  let y = margin;

  // Helper for adding new page if content overflows
  const checkPageBreak = (neededHeight: number = 20) => {
    if (y + neededHeight > pageHeight - margin) {
      doc.addPage();
      y = margin;
      drawPageBorder();
    }
  };

  const drawPageBorder = () => {
    // Subtle top banner line
    doc.setDrawColor(16, 185, 129); // emerald-500
    doc.setLineWidth(1.5);
    doc.line(margin, margin - 5, pageWidth - margin, margin - 5);
  };

  // Header Banner
  doc.setFillColor(6, 78, 59); // emerald-900
  doc.roundedRect(margin, y, contentWidth, 26, 3, 3, "F");

  // Title in Header
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text("FLORAGUIDE BOTANICAL MANUAL", margin + 6, y + 10);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(167, 243, 208); // emerald-200
  doc.text(`Precision Care & Cultivation Dossier • Generated on ${new Date().toLocaleDateString()}`, margin + 6, y + 18);

  y += 32;

  // Plant Identification Block
  doc.setFillColor(245, 245, 244); // stone-100
  doc.setDrawColor(231, 229, 228); // stone-200
  doc.setLineWidth(0.3);
  doc.roundedRect(margin, y, contentWidth, 24, 2, 2, "FD");

  doc.setTextColor(28, 25, 23); // stone-900
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text(plant.commonName || "Botanical Plant", margin + 5, y + 8);

  doc.setFont("helvetica", "italic");
  doc.setFontSize(10);
  doc.setTextColor(5, 150, 105); // emerald-600
  doc.text(plant.scientificName || "N/A", margin + 5, y + 14);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(87, 83, 78); // stone-600
  doc.text(
    `Family: ${plant.family || "Unknown"}  |  Type: ${plant.plantType || "Flora"}  |  Growth: ${plant.growthRate || "Moderate"}  |  Max Size: ${plant.maxSize || "Varies"}`,
    margin + 5,
    y + 20
  );

  y += 28;

  // Health Assessment & Pet Safety Pill Summary
  checkPageBreak(25);
  doc.setFillColor(236, 253, 245); // emerald-50
  doc.setDrawColor(167, 243, 208); // emerald-200
  doc.roundedRect(margin, y, contentWidth, 16, 2, 2, "FD");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(6, 95, 70); // emerald-800
  doc.text(`Health Status: ${plant.healthAssessment?.status || "Healthy"}`, margin + 4, y + 6);

  const toxSummary = `Cats: ${plant.toxicity?.toxicToCats ? "TOXIC ⚠️" : "Safe ✅"} | Dogs: ${plant.toxicity?.toxicToDogs ? "TOXIC ⚠️" : "Safe ✅"} | Humans: ${plant.toxicity?.toxicToHumans ? "Toxic ⚠️" : "Safe ✅"}`;
  doc.text(`Toxicity Safety: ${toxSummary}`, margin + 4, y + 11);

  y += 20;

  // Section Builder Helper
  const addSection = (title: string, items: Array<{ label: string; text: string }>, badgeColor: [number, number, number] = [16, 185, 129]) => {
    checkPageBreak(25);

    // Section Header with Emerald Icon Bar
    doc.setFillColor(badgeColor[0], badgeColor[1], badgeColor[2]);
    doc.rect(margin, y, 3.5, 6, "F");

    doc.setTextColor(15, 23, 42);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10.5);
    doc.text(title.toUpperCase(), margin + 6, y + 4.8);

    y += 8;

    items.forEach((item) => {
      if (!item.text) return;
      checkPageBreak(14);

      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.5);
      doc.setTextColor(5, 150, 105);
      doc.text(`• ${item.label}:`, margin + 4, y);

      const labelWidth = doc.getTextWidth(`• ${item.label}: `);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(55, 65, 81);

      // Split text if it wraps
      const wrapped = doc.splitTextToSize(item.text, contentWidth - labelWidth - 6);
      doc.text(wrapped, margin + 4 + labelWidth, y);
      y += Math.max(wrapped.length * 4.2, 5);
    });

    y += 3;
  };

  const care = plant.careInstructions;

  // 1. Sunlight & Exposure
  if (care?.light) {
    addSection("1. Sunlight & Light Requirements", [
      { label: "Optimal Light", text: care.light.level },
      { label: "Daily Exposure", text: care.light.hoursPerDay },
      { label: "Ideal Placement", text: care.light.placementTips },
      { label: "Avoid Exposure", text: care.light.avoid },
    ]);
  }

  // 2. Watering & Hydration Routine
  if (care?.watering) {
    addSection("2. Watering & Moisture Protocol", [
      { label: "Watering Frequency", text: care.watering.frequency },
      { label: "Recommended Method", text: care.watering.method },
      { label: "Target Moisture", text: care.watering.moistureLevel },
      { label: "Winter Adjustment", text: care.watering.winterAdjustment },
      { label: "Water Purity", text: care.watering.waterType },
    ]);
  }

  // 3. Soil & Substrate
  if (care?.soil) {
    addSection("3. Soil Substrate & Drainage", [
      { label: "Ideal Soil Recipe", text: care.soil.idealSoilMix },
      { label: "Target pH Range", text: care.soil.phRange },
      { label: "Drainage Importance", text: care.soil.drainageImportance },
    ]);
  }

  // 4. Humidity & Temperature
  if (care?.humidityAndTemperature) {
    addSection("4. Temperature & Humidity Microclimate", [
      { label: "Ideal Temperature", text: care.humidityAndTemperature.idealTemp },
      { label: "Minimum Safety Temp", text: care.humidityAndTemperature.minTemp },
      { label: "Target Humidity", text: care.humidityAndTemperature.humidityRange },
      { label: "Humidity Techniques", text: care.humidityAndTemperature.humidityTips },
    ]);
  }

  // 5. Fertilizing & Plant Nutrition
  if (care?.fertilizing) {
    addSection("5. Fertilizing & Nutrition", [
      { label: "Feeding Frequency", text: care.fertilizing.frequency },
      { label: "Fertilizer Type & NPK", text: care.fertilizing.type },
      { label: "Winter Dormancy Rule", text: care.fertilizing.winterRule },
    ]);
  }

  // 6. Pruning & Leaf Maintenance
  if (care?.pruningAndCleaning) {
    addSection("6. Pruning & Foliage Grooming", [
      { label: "Pruning Guidance", text: care.pruningAndCleaning.pruningTips },
      { label: "Leaf Cleaning Method", text: care.pruningAndCleaning.leafCleaning },
    ]);
  }

  // 7. Propagation & Repotting
  if (care?.propagation || care?.repotting) {
    addSection("7. Propagation & Repotting Schedule", [
      { label: "Propagation Methods", text: care.propagation?.bestMethods?.join(", ") || "" },
      { label: "Best Season", text: care.propagation?.bestSeason || "" },
      { label: "Step-by-step Guide", text: care.propagation?.stepByStep || "" },
      { label: "Repotting Frequency", text: care.repotting?.frequency || "" },
      { label: "Pot Size Recommendation", text: care.repotting?.potSizeRecommendation || "" },
      { label: "Signs Repotting is Due", text: care.repotting?.signsNeeded?.join(", ") || "" },
    ]);
  }

  // 8. Toxicity & Pet Safety In-Depth
  if (plant.toxicity) {
    addSection("8. Toxicity & Chemical Safety", [
      { label: "Cat Safety", text: plant.toxicity.toxicToCats ? "Toxic to felines (Keep out of reach)" : "Non-toxic and cat safe" },
      { label: "Dog Safety", text: plant.toxicity.toxicToDogs ? "Toxic to canines" : "Non-toxic and dog safe" },
      { label: "Human Contact", text: plant.toxicity.toxicToHumans ? "Can cause irritation or gastrointestinal upset if ingested" : "Safe for handling" },
      { label: "Specific Toxicity Details", text: plant.toxicity.details || "None reported." },
    ], [225, 29, 72]); // rose-600
  }

  // 9. Common Problems & Treatment Solutions
  if (plant.commonProblems && plant.commonProblems.length > 0) {
    checkPageBreak(30);
    doc.setFillColor(217, 119, 6); // amber-600
    doc.rect(margin, y, 3.5, 6, "F");

    doc.setTextColor(15, 23, 42);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10.5);
    doc.text("9. COMMON BOTANICAL ISSUES & SOLUTIONS", margin + 6, y + 4.8);
    y += 8;

    plant.commonProblems.slice(0, 4).forEach((prob) => {
      checkPageBreak(18);
      doc.setFillColor(254, 243, 199); // amber-100
      doc.roundedRect(margin + 2, y, contentWidth - 4, 15, 1.5, 1.5, "F");

      doc.setFont("helvetica", "bold");
      doc.setFontSize(8);
      doc.setTextColor(180, 83, 9); // amber-700
      doc.text(`Symptom: ${prob.symptom}`, margin + 5, y + 4);

      doc.setFont("helvetica", "normal");
      doc.setTextColor(69, 26, 3);
      doc.text(`Cause: ${prob.probableCause}`, margin + 5, y + 8);
      doc.text(`Fix: ${prob.solution}`, margin + 5, y + 12);

      y += 18;
    });
  }

  // 10. Quick Routine Checklist
  if (plant.quickChecklist && plant.quickChecklist.length > 0) {
    checkPageBreak(25);
    doc.setFillColor(16, 185, 129);
    doc.rect(margin, y, 3.5, 6, "F");

    doc.setTextColor(15, 23, 42);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10.5);
    doc.text("10. WEEKLY CARE CHECKLIST", margin + 6, y + 4.8);
    y += 8;

    plant.quickChecklist.forEach((chk) => {
      checkPageBreak(8);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.5);
      doc.setTextColor(30, 41, 59);
      doc.text(`[   ]  ${chk}`, margin + 5, y);
      y += 5;
    });
    y += 2;
  }

  // Botanical Trivia
  if (plant.botanicalTrivia) {
    checkPageBreak(18);
    doc.setFillColor(240, 253, 250); // teal-50
    doc.setDrawColor(94, 234, 212); // teal-300
    doc.roundedRect(margin, y, contentWidth, 14, 2, 2, "FD");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(15, 118, 110); // teal-700
    doc.text("BOTANICAL TRIVIA & ORIGIN:", margin + 4, y + 5);

    doc.setFont("helvetica", "italic");
    doc.setTextColor(19, 78, 74);
    const triviaWrapped = doc.splitTextToSize(plant.botanicalTrivia, contentWidth - 8);
    doc.text(triviaWrapped, margin + 4, y + 9);

    y += 16;
  }

  // Page Numbers Footer on all pages
  const totalPages = (doc as any).internal.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(156, 163, 175);
    doc.text(
      `FloraGuide AI Botanical Assistant • ${plant.commonName || "Plant"} Care Dossier • Page ${i} of ${totalPages}`,
      pageWidth / 2,
      pageHeight - 6,
      { align: "center" }
    );
  }

  // Save the PDF
  const filename = `${(plant.commonName || "plant").toLowerCase().replace(/[^a-z0-9]/g, "_")}_care_guide.pdf`;
  doc.save(filename);
};
