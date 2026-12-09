import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { APPLE_SPRING_PANEL, APPLE_SPRING_SNAPPY, APPLE_SPRING_UI } from "../lib/motion";
import { LogoLoader } from "./ui/LogoLoader";

interface WelcomeScreenProps {
  onComplete: () => void;
}

export function WelcomeScreen({ onComplete }: WelcomeScreenProps) {
  useEffect(() => {
    const timer = setTimeout(() => {
      onComplete();
    }, 4500); // Wait 4.5s before hiding for more complex animations

    return () => clearTimeout(timer);
  }, [onComplete]);

  return (
    <motion.div
      className="fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-[#000000] overflow-hidden"
      exit={{ opacity: 0, scale: 1.04, filter: "blur(8px)", transition: APPLE_SPRING_SNAPPY }}
    >
      <div className="relative flex flex-col items-center z-10 w-full px-4">
        <motion.div
          initial={{ scale: 0.78, opacity: 0, filter: "blur(8px)", y: 16 }}
          animate={{ scale: 1, opacity: 1, filter: "blur(0px)", y: 0 }}
          transition={{ ...APPLE_SPRING_PANEL, delay: 0.5 }}
          className="mb-8 flex items-center justify-center overflow-hidden"
        >
          <LogoLoader className="w-24 h-24 md:w-32 md:h-32 text-white" glow={true} />
        </motion.div>

        <motion.div
          className="overflow-hidden flex flex-col items-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ ...APPLE_SPRING_UI, delay: 0.7 }}
        >
          <motion.h1 
            className="text-4xl md:text-6xl font-black tracking-widest uppercase mb-1 bg-clip-text text-transparent bg-gradient-to-b from-slate-100 via-white to-slate-300 drop-shadow-[0_2px_10px_rgba(255,255,255,0.2)] text-center"
            initial={{ y: 48, filter: "blur(8px)" }}
            animate={{ y: 0, filter: "blur(0px)" }}
            transition={{ ...APPLE_SPRING_PANEL, delay: 0.9 }}
          >
            TRIYUGA
          </motion.h1>
          <motion.h2 
            className="text-xl md:text-3xl font-bold tracking-[0.4em] uppercase mb-5 bg-clip-text text-transparent bg-gradient-to-b from-blue-300 via-[#234B8C] to-indigo-900 drop-shadow-[0_2px_10px_rgba(35,75,140,0.4)] text-center"
            initial={{ y: 48, filter: "blur(8px)" }}
            animate={{ y: 0, filter: "blur(0px)" }}
            transition={{ ...APPLE_SPRING_PANEL, delay: 1.05 }}
          >
            CLASSES
          </motion.h2>
        </motion.div>
        
        <div className="overflow-hidden">
          <motion.p
            className="text-xs md:text-sm font-semibold tracking-[0.4em] uppercase text-zinc-400 text-center"
            initial={{ y: -14, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ ...APPLE_SPRING_UI, delay: 1.5 }}
          >
            Institute Management <span className="text-[#F2B23E] drop-shadow-[0_0_8px_rgba(242,178,62,0.5)]">System</span>
          </motion.p>
        </div>
      </div>

      <motion.div
        className="absolute bottom-12 left-0 right-0 flex justify-center z-10"
        initial={{ opacity: 0, y: 20, filter: "blur(5px)" }}
        animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
        transition={{ ...APPLE_SPRING_PANEL, delay: 2.1 }}
      >
        <div className="flex flex-col items-center gap-1.5 backdrop-blur-md bg-[#000000]/45 px-6 py-3 rounded-2xl border border-zinc-700/50 shadow-2xl">
          <p className="text-zinc-400 text-[10px] tracking-widest uppercase mb-0 font-medium">Crafted With Excellence</p>
          <p className="text-zinc-200 text-xs tracking-widest uppercase flex items-center gap-2">
            Developed by <span className="bg-clip-text text-transparent bg-gradient-to-b from-amber-300 to-[#F2B23E] font-black tracking-[0.2em] text-sm drop-shadow-[0_1px_1px_rgba(0,0,0,0.5)]">AYUSH</span>
          </p>
        </div>
      </motion.div>
      
      {/* Loading progress bar indicator */}
      <motion.div 
        className="absolute bottom-0 left-0 h-1 bg-gradient-to-r from-transparent via-[#234B8C] to-transparent"
        initial={{ width: "0%", opacity: 0, left: "50%" }}
        animate={{ width: "100%", opacity: 1, left: "0%" }}
        transition={{ delay: 0.4, duration: 4, ease: "easeInOut" }}
      />
    </motion.div>
  );
}
