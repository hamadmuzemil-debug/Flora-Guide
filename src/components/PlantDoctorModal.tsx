import React from "react";
import { motion } from "motion/react";
import { PlantDoctorView } from "./PlantDoctorView";

interface PlantDoctorModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialImage?: string | null;
}

export const PlantDoctorModal: React.FC<PlantDoctorModalProps> = ({
  isOpen,
  onClose,
  initialImage,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-stone-950/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="bg-stone-50 rounded-3xl max-w-4xl w-full p-4 sm:p-6 shadow-2xl border border-stone-200 my-8 max-h-[92vh] overflow-y-auto"
      >
        <PlantDoctorView
          initialImage={initialImage || undefined}
          isModal={true}
          onClose={onClose}
        />
      </motion.div>
    </div>
  );
};
