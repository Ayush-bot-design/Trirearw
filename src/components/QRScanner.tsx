import React, { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Button } from './ui/button';
import { Camera, X } from 'lucide-react';

interface QRScannerProps {
  onScan: (decodedText: string) => void;
  onClose: () => void;
}

export function QRScanner({ onScan, onClose }: QRScannerProps) {
  const [hasCameraInfo, setHasCameraInfo] = useState(false);
  const [errorStatus, setErrorStatus] = useState<string | null>(null);
  const scannerRef = useRef<Html5Qrcode | null>(null);

  useEffect(() => {
    let html5QrCode = new Html5Qrcode("qr-reader");
    scannerRef.current = html5QrCode;

    const startScanner = async () => {
      try {
        const hasCamera = await Html5Qrcode.getCameras();
        if (hasCamera && hasCamera.length > 0) {
          setHasCameraInfo(true);
          await html5QrCode.start(
            { facingMode: "environment" },
            { fps: 10, qrbox: { width: 250, height: 250 } },
            (decodedText) => {
              onScan(decodedText);
              html5QrCode.stop().catch(console.error);
            },
            (error) => {
              // quiet error
            }
          );
        } else {
          setErrorStatus("No cameras found on device.");
        }
      } catch (err: any) {
        console.error("Camera access error:", err);
        setErrorStatus("Camera access denied or unavailable. Please use the manual ID input.");
      }
    };

    startScanner();

    return () => {
      if (scannerRef.current) {
        if (scannerRef.current.isScanning) {
          scannerRef.current.stop().catch(console.warn).finally(() => {
            scannerRef.current?.clear();
          });
        } else {
          scannerRef.current.clear();
        }
      }
    };
  }, [onScan]);

  return (
    <div className="flex flex-col items-center">
      <div className="relative w-full max-w-sm rounded-xl overflow-hidden bg-slate-900 aspect-square shadow-inner flex items-center justify-center">
        {!hasCameraInfo && !errorStatus && (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-400 gap-3">
             <Camera className="w-8 h-8 animate-pulse text-slate-500" />
             <p className="text-xs font-medium tracking-wide">REQUESTING CAMERA ACCESS...</p>
          </div>
        )}
        {errorStatus && (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-rose-400 gap-3 p-6 text-center">
             <X className="w-8 h-8 text-rose-500" />
             <p className="text-xs font-bold tracking-wide">{errorStatus}</p>
          </div>
        )}
        <div id="qr-reader" className="w-full h-full" />
        
        {/* Overlay targeting crosshair */}
        {hasCameraInfo && !errorStatus && (
          <div className="absolute inset-0 pointer-events-none border-[40px] border-black/40">
             <div className="w-full h-full border-2 border-blue-400 rounded-lg shadow-[0_0_0_9999px_rgba(0,0,0,0.5)]">
               <div className="absolute top-0 left-0 w-4 h-4 border-t-4 border-l-4 border-blue-400 -mt-0.5 -ml-0.5" />
               <div className="absolute top-0 right-0 w-4 h-4 border-t-4 border-r-4 border-blue-400 -mt-0.5 -mr-0.5" />
               <div className="absolute bottom-0 left-0 w-4 h-4 border-b-4 border-l-4 border-blue-400 -mb-0.5 -ml-0.5" />
               <div className="absolute bottom-0 right-0 w-4 h-4 border-b-4 border-r-4 border-blue-400 -mb-0.5 -mr-0.5" />
             </div>
          </div>
        )}
      </div>
      <p className="mt-4 text-[10px] font-black uppercase tracking-widest text-slate-400">Position the QR Code within the frame</p>
    </div>
  );
}
