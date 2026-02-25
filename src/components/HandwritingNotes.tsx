import React, { useState, useRef } from 'react';
import { UploadCloud, FileText, Download, Loader2, Image as ImageIcon } from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';

pdfjsLib.GlobalWorkerOptions.workerSrc = `//unpkg.com/pdfjs-dist@${pdfjsLib.version}/build/pdf.worker.min.mjs`;

const FONTS = [
  { name: 'Caveat', label: 'Caveat (Casual)' },
  { name: 'Indie Flower', label: 'Indie Flower (Playful)' },
  { name: 'Patrick Hand', label: 'Patrick Hand (Neat)' }
];

const COLORS = [
  { name: 'Blue', value: '#1e3a8a' },
  { name: 'Black', value: '#111827' },
  { name: 'Red', value: '#991b1b' }
];

const HandwritingNotes = () => {
  const [file, setFile] = useState<File | null>(null);
  const [text, setText] = useState('');
  const [images, setImages] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [font, setFont] = useState(FONTS[0].name);
  const [color, setColor] = useState(COLORS[0].value);
  const [fontSize, setFontSize] = useState(24);
  const [lineHeight, setLineHeight] = useState(1.8);
  
  const previewRef = useRef<HTMLDivElement>(null);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const uploadedFile = e.target.files?.[0];
    if (!uploadedFile) return;

    setFile(uploadedFile);
    setLoading(true);
    setText('');
    setImages([]);

    try {
      if (uploadedFile.type === 'application/pdf') {
        const arrayBuffer = await uploadedFile.arrayBuffer();
        const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
        let fullText = '';
        const extractedImages: string[] = [];

        for (let i = 1; i <= pdf.numPages; i++) {
          const page = await pdf.getPage(i);
          const textContent = await page.getTextContent();
          const pageText = textContent.items.map((item: any) => item.str).join(' ');
          fullText += pageText + '\n\n';

          // Extract images (simplified approach, actual PDF image extraction is complex)
          // We'll just render the page to a canvas and use it as an image if it has few text items
          if (textContent.items.length < 10) {
            const viewport = page.getViewport({ scale: 1.5 });
            const canvas = document.createElement('canvas');
            const context = canvas.getContext('2d');
            if (context) {
              canvas.height = viewport.height;
              canvas.width = viewport.width;
              await page.render({ canvasContext: context, viewport } as any).promise;
              extractedImages.push(canvas.toDataURL('image/jpeg', 0.8));
            }
          }
        }
        setText(fullText.trim());
        setImages(extractedImages);
      } else if (uploadedFile.type === 'text/plain') {
        const text = await uploadedFile.text();
        setText(text);
      }
    } catch (error) {
      console.error('Error parsing file:', error);
      alert('Error reading file. Please try another file.');
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadPDF = async () => {
    if (!previewRef.current) return;
    
    setLoading(true);
    try {
      const canvas = await html2canvas(previewRef.current, {
        scale: 2,
        useCORS: true,
        logging: false,
        backgroundColor: '#ffffff'
      });
      
      const imgData = canvas.toDataURL('image/jpeg', 0.95);
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4'
      });
      
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = (canvas.height * pdfWidth) / canvas.width;
      
      pdf.addImage(imgData, 'JPEG', 0, 0, pdfWidth, pdfHeight);
      pdf.save('handwritten-notes.pdf');
    } catch (error) {
      console.error('Error generating PDF:', error);
      alert('Failed to generate PDF.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <header>
        <h1 className="text-2xl font-bold text-slate-900">Handwritten Notes Generator</h1>
        <p className="text-slate-500 text-sm mt-1">Upload a PDF or text file to convert it into realistic handwritten notes.</p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Controls Panel */}
        <div className="lg:col-span-1 space-y-6">
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
            <h2 className="text-lg font-semibold text-slate-800 mb-4">1. Upload File</h2>
            <label className="flex flex-col items-center justify-center w-full h-32 border-2 border-slate-300 border-dashed rounded-xl cursor-pointer bg-slate-50 hover:bg-slate-100 transition-colors">
              <div className="flex flex-col items-center justify-center pt-5 pb-6">
                <UploadCloud className="w-8 h-8 text-slate-400 mb-2" />
                <p className="text-sm text-slate-600 font-medium">Click to upload PDF or TXT</p>
                <p className="text-xs text-slate-500 mt-1">Max size: 10MB</p>
              </div>
              <input type="file" className="hidden" accept=".pdf,.txt" onChange={handleFileUpload} />
            </label>
            {file && (
              <div className="mt-4 flex items-center p-3 bg-indigo-50 rounded-lg border border-indigo-100">
                <FileText className="w-5 h-5 text-indigo-500 mr-3 flex-shrink-0" />
                <span className="text-sm text-indigo-900 font-medium truncate">{file.name}</span>
              </div>
            )}
          </div>

          <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
            <h2 className="text-lg font-semibold text-slate-800 mb-4">2. Customize Style</h2>
            
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Font Style</label>
                <select 
                  value={font}
                  onChange={(e) => setFont(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                >
                  {FONTS.map(f => (
                    <option key={f.name} value={f.name}>{f.label}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Ink Color</label>
                <div className="flex space-x-3">
                  {COLORS.map(c => (
                    <button
                      key={c.name}
                      onClick={() => setColor(c.value)}
                      className={`w-8 h-8 rounded-full border-2 transition-transform ${color === c.value ? 'scale-110 ring-2 ring-offset-2 ring-indigo-500' : 'border-slate-200 hover:scale-105'}`}
                      style={{ backgroundColor: c.value }}
                      title={c.name}
                    />
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Font Size: {fontSize}px</label>
                <input 
                  type="range" 
                  min="16" 
                  max="36" 
                  value={fontSize} 
                  onChange={(e) => setFontSize(Number(e.target.value))}
                  className="w-full accent-indigo-600"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Line Height: {lineHeight}</label>
                <input 
                  type="range" 
                  min="1.2" 
                  max="2.5" 
                  step="0.1"
                  value={lineHeight} 
                  onChange={(e) => setLineHeight(Number(e.target.value))}
                  className="w-full accent-indigo-600"
                />
              </div>
            </div>
          </div>

          <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
            <h2 className="text-lg font-semibold text-slate-800 mb-4">3. Export</h2>
            <button
              onClick={handleDownloadPDF}
              disabled={!text || loading}
              className="w-full py-3 px-4 bg-indigo-600 text-white rounded-xl font-medium hover:bg-indigo-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center"
            >
              {loading ? <Loader2 className="w-5 h-5 animate-spin mr-2" /> : <Download className="w-5 h-5 mr-2" />}
              Download as PDF
            </button>
          </div>
        </div>

        {/* Preview Panel */}
        <div className="lg:col-span-2">
          <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden flex flex-col h-full min-h-[600px]">
            <div className="p-4 border-b border-slate-100 bg-slate-50 flex justify-between items-center">
              <h2 className="text-sm font-semibold text-slate-700 uppercase tracking-wider">Preview</h2>
              <div className="flex items-center space-x-2 text-xs text-slate-500">
                <span className="px-2 py-1 bg-white rounded-md border border-slate-200">A4 Size</span>
              </div>
            </div>
            
            <div className="flex-1 p-8 bg-slate-200 overflow-y-auto flex justify-center">
              {loading && !text ? (
                <div className="flex flex-col items-center justify-center h-full text-slate-500">
                  <Loader2 className="w-8 h-8 animate-spin mb-4 text-indigo-600" />
                  <p>Processing document...</p>
                </div>
              ) : text ? (
                <div 
                  ref={previewRef}
                  className="bg-white shadow-md mx-auto relative"
                  style={{ 
                    width: '210mm', 
                    minHeight: '297mm',
                    padding: '20mm',
                    backgroundImage: 'repeating-linear-gradient(transparent, transparent 31px, #e5e7eb 31px, #e5e7eb 32px)',
                    backgroundSize: '100% 32px',
                    backgroundPositionY: '20mm'
                  }}
                >
                  {/* Margin Line */}
                  <div className="absolute left-[25mm] top-0 bottom-0 w-px bg-red-300"></div>
                  
                  <div 
                    className="relative z-10 pl-[10mm]"
                    style={{ 
                      fontFamily: `"${font}", cursive`, 
                      color: color,
                      fontSize: `${fontSize}px`,
                      lineHeight: `${lineHeight}`,
                      whiteSpace: 'pre-wrap',
                      wordBreak: 'break-word'
                    }}
                  >
                    {text}
                    
                    {images.length > 0 && (
                      <div className="mt-8 space-y-6">
                        {images.map((img, idx) => (
                          <div key={idx} className="border-2 border-slate-200 p-2 rounded-lg inline-block bg-white transform -rotate-1 shadow-sm">
                            <img src={img} alt={`Extracted ${idx}`} className="max-w-full h-auto max-h-64 object-contain" />
                            <div className="text-center mt-2 text-sm text-slate-500 font-sans flex items-center justify-center">
                              <ImageIcon className="w-4 h-4 mr-1" /> Fig {idx + 1}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center h-full text-slate-400">
                  <FileText className="w-16 h-16 mb-4 opacity-20" />
                  <p>Upload a file to see preview</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default HandwritingNotes;
