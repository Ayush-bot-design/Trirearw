import { motion } from "motion/react";

interface LogoLoaderProps {
  className?: string;
  glow?: boolean;
  progress?: number;
}

export function LogoLoader({ className = "w-16 h-16 text-slate-900 dark:text-white", glow = true, progress }: LogoLoaderProps) {
  return (
    <div className={`relative flex flex-col items-center justify-center ${className}`}>
      <motion.svg 
        viewBox="0 0 100 100" 
        className="w-full h-full drop-shadow-sm" 
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* The Square outline */}
        <motion.path 
          d="M 25,45 L 25,20 L 75,20 L 75,80 L 45,80" 
          fill="none" 
          stroke="#F2B23E" 
          strokeWidth="4"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={{ pathLength: 0, opacity: 0.5 }}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={{ duration: 1.5, ease: "easeInOut", repeat: Infinity, repeatType: "reverse" }}
        />
        {/* The T */}
        <motion.path 
          d="M 38,35 L 62,35 M 50,35 L 50,65" 
          fill="none" 
          stroke="currentColor" 
          strokeWidth="5" 
          strokeLinecap="square"
          initial={{ opacity: 0.3, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 1.5, ease: "easeInOut", repeat: Infinity, repeatType: "reverse", delay: 0.2 }}
        />
      </motion.svg>
      {progress !== undefined && (
        <div className="absolute -bottom-6 text-xs font-semibold text-slate-500">
          {Math.round(progress)}%
        </div>
      )}
    </div>
  );
}
