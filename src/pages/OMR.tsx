export function OMR() {
  return (
    <div className="w-full h-screen overflow-hidden bg-black">
      <iframe
        src="https://omr-phcn.onrender.com/"
        className="w-full h-full border-none"
        title="OMR Tool"
        allow="camera; microphone; clipboard-read; clipboard-write"
        sandbox="allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox allow-same-origin allow-scripts allow-downloads"
      />
    </div>
  );
}
