import { jsPDF } from "jspdf";

// Dynamically load PDF.js from a robust public CDN to avoid bundler/worker configuration complexities
const loadPdfJs = (): Promise<any> => {
  return new Promise((resolve, reject) => {
    if ((window as any).pdfjsLib) {
      resolve((window as any).pdfjsLib);
      return;
    }

    const script = document.createElement("script");
    script.src = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.4.120/pdf.min.js";
    script.onload = () => {
      const pdfjsLib = (window as any).pdfjsLib;
      // Configure CDN worker path
      pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.4.120/pdf.worker.min.js";
      resolve(pdfjsLib);
    };
    script.onerror = (err) => {
      console.error("Failed to load PDF.js script dynamically from CDN", err);
      reject(new Error("Failed to load PDF compression engine from CDN."));
    };
    document.head.appendChild(script);
  });
};

/**
 * Compresses an image file client-side by resizing and re-encoding with canvas
 */
export const compressImage = (file: File, quality: number, maxDimension: number): Promise<File> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (event) => {
      const img = new Image();
      img.src = event.target?.result as string;
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(file);
          return;
        }

        let width = img.width;
        let height = img.height;

        // Downscale image if it exceeds maxDimension
        if (width > maxDimension || height > maxDimension) {
          if (width > height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }

        canvas.width = width;
        canvas.height = height;

        // Ensure proper background if transparent PNG
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        canvas.toBlob(
          (blob) => {
            if (blob) {
              const compressedFile = new File([blob], file.name, {
                type: "image/jpeg",
                lastModified: Date.now()
              });
              resolve(compressedFile);
            } else {
              resolve(file);
            }
          },
          "image/jpeg",
          quality
        );
      };
      img.onerror = (err) => reject(err);
    };
    reader.onerror = (err) => reject(err);
  });
};

/**
 * Compresses a PDF file client-side by rendering pages to canvas and compiling back into jsPDF
 */
export const compressPdf = async (
  file: File, 
  quality: number, 
  scale: number,
  onProgress?: (progress: number) => void
): Promise<File> => {
  const pdfjsLib = await loadPdfJs();
  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  const numPages = pdf.numPages;

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "px",
    compress: true
  });

  for (let i = 1; i <= numPages; i++) {
    if (onProgress) {
      onProgress(Math.round(((i - 1) / numPages) * 100));
    }

    const page = await pdf.getPage(i);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) continue;

    canvas.width = viewport.width;
    canvas.height = viewport.height;

    // Fill background as white to prevent transparent artifacts
    context.fillStyle = "#FFFFFF";
    context.fillRect(0, 0, viewport.width, viewport.height);

    await page.render({
      canvasContext: context,
      viewport: viewport
    }).promise;

    // Get compressed image data URL
    const imgData = canvas.toDataURL("image/jpeg", quality);

    if (i > 1) {
      doc.addPage();
    }

    const pdfPageWidth = doc.internal.pageSize.getWidth();
    const pdfPageHeight = doc.internal.pageSize.getHeight();

    // Maintain original aspect ratio on jsPDF page
    const widthRatio = pdfPageWidth / viewport.width;
    const heightRatio = pdfPageHeight / viewport.height;
    const ratio = Math.min(widthRatio, heightRatio);

    const imgWidth = viewport.width * ratio;
    const imgHeight = viewport.height * ratio;

    // Center image on page
    const x = (pdfPageWidth - imgWidth) / 2;
    const y = (pdfPageHeight - imgHeight) / 2;

    doc.addImage(imgData, "JPEG", x, y, imgWidth, imgHeight, undefined, "FAST");
  }

  if (onProgress) {
    onProgress(100);
  }

  const compressedBlob = doc.output("blob");
  return new File([compressedBlob], file.name, {
    type: "application/pdf",
    lastModified: Date.now()
  });
};

export interface CompressionResult {
  file: File;
  originalSize: number;
  compressedSize: number;
  savingsPercent: number;
}

/**
 * Primary compression dispatcher
 * qualityLevel: "high" (max size reduction), "balanced" (recommended), "low" (best visual quality)
 */
export const compressDocument = async (
  file: File,
  qualityLevel: "high" | "balanced" | "low",
  onProgress?: (progress: number) => void
): Promise<CompressionResult> => {
  const originalSize = file.size;
  let compressedFile: File;

  // Configuration thresholds based on compression level (optimized for uncompromised legibility)
  let pdfQuality = 0.75;
  let pdfScale = 1.6;
  let imgQuality = 0.78;
  let imgMaxDim = 2200;

  if (qualityLevel === "high") {
    pdfQuality = 0.6;
    pdfScale = 1.3;
    imgQuality = 0.62;
    imgMaxDim = 1600;
  } else if (qualityLevel === "low") {
    pdfQuality = 0.88;
    pdfScale = 2.2;
    imgQuality = 0.88;
    imgMaxDim = 3200;
  }

  const isPdf = file.type === "application/pdf" || file.name.endsWith(".pdf");
  const isImage = file.type.startsWith("image/");

  if (isPdf) {
    compressedFile = await compressPdf(file, pdfQuality, pdfScale, onProgress);
  } else if (isImage) {
    if (onProgress) onProgress(30);
    compressedFile = await compressImage(file, imgQuality, imgMaxDim);
    if (onProgress) onProgress(100);
  } else {
    // Unsupported files bypass compression
    compressedFile = file;
    if (onProgress) onProgress(100);
  }

  // Prevent returning larger files
  if (compressedFile.size >= originalSize) {
    return {
      file,
      originalSize,
      compressedSize: originalSize,
      savingsPercent: 0
    };
  }

  const savingsPercent = Math.round(((originalSize - compressedFile.size) / originalSize) * 100);

  return {
    file: compressedFile,
    originalSize,
    compressedSize: compressedFile.size,
    savingsPercent
  };
};
