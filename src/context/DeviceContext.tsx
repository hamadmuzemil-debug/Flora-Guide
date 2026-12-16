import React, { createContext, useContext, useState, useEffect } from "react";

export type DeviceType = "mobile" | "tablet" | "desktop";

interface DeviceContextType {
  deviceType: DeviceType;
  isMobile: boolean;
  isTablet: boolean;
  isDesktop: boolean;
  screenWidth: number;
  screenHeight: number;
  orientation: "portrait" | "landscape";
  touchCapable: boolean;
}

const DeviceContext = createContext<DeviceContextType>({
  deviceType: "desktop",
  isMobile: false,
  isTablet: false,
  isDesktop: true,
  screenWidth: 1200,
  screenHeight: 800,
  orientation: "landscape",
  touchCapable: false,
});

export const DeviceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [deviceInfo, setDeviceInfo] = useState<DeviceContextType>(() => {
    if (typeof window === "undefined") {
      return {
        deviceType: "desktop",
        isMobile: false,
        isTablet: false,
        isDesktop: true,
        screenWidth: 1200,
        screenHeight: 800,
        orientation: "landscape",
        touchCapable: false,
      };
    }

    const width = window.innerWidth;
    const height = window.innerHeight;
    const isTouch = typeof navigator !== "undefined" && (navigator.maxTouchPoints > 0 || "ontouchstart" in window);
    
    let type: DeviceType = "desktop";
    if (width < 640) {
      type = "mobile";
    } else if (width < 1024) {
      type = "tablet";
    }

    return {
      deviceType: type,
      isMobile: type === "mobile",
      isTablet: type === "tablet",
      isDesktop: type === "desktop",
      screenWidth: width,
      screenHeight: height,
      orientation: width > height ? "landscape" : "portrait",
      touchCapable: isTouch,
    };
  });

  useEffect(() => {
    const handleResize = () => {
      const width = window.innerWidth;
      const height = window.innerHeight;
      const isTouch = typeof navigator !== "undefined" && (navigator.maxTouchPoints > 0 || "ontouchstart" in window);

      let type: DeviceType = "desktop";
      if (width < 640) {
        type = "mobile";
      } else if (width < 1024) {
        type = "tablet";
      }

      setDeviceInfo({
        deviceType: type,
        isMobile: type === "mobile",
        isTablet: type === "tablet",
        isDesktop: type === "desktop",
        screenWidth: width,
        screenHeight: height,
        orientation: width > height ? "landscape" : "portrait",
        touchCapable: isTouch,
      });
    };

    window.addEventListener("resize", handleResize);
    window.addEventListener("orientationchange", handleResize);

    return () => {
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("orientationchange", handleResize);
    };
  }, []);

  return <DeviceContext.Provider value={deviceInfo}>{children}</DeviceContext.Provider>;
};

export const useDevice = () => useContext(DeviceContext);
