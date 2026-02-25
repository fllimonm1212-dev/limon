import React, { useState } from 'react';
import { FileText, Download, FileDown, Type, Loader2 } from 'lucide-react';
import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas';

const TextToPdf = () => {
  const [text, setText] = useState('');
  const [fileName, setFileName] = useState('document');
  const [isGenerating, setIsGenerating] = useState(false);

  const handleDownload = async () => {
    if (!text.trim()) return;
    setIsGenerating(true);

    try {
      // Create a temporary container to render the text exactly as it appears
      // This allows the browser to handle complex text layouts like Bengali ligatures
      const container = document.createElement('div');
      container.style.position = 'absolute';
      container.style.left = '-9999px';
      container.style.top = '0';
      // A4 width in pixels at 96 DPI is ~794px
      container.style.width = '794px'; 
      container.style.backgroundColor = 'white';
      container.style.padding = '40px'; // Margin
      container.style.boxSizing = 'border-box';
      container.style.fontFamily = 'system-ui, -apple-system, sans-serif'; 
      container.style.fontSize = '16px';
      container.style.lineHeight = '1.6';
      container.style.whiteSpace = 'pre-wrap';
      container.style.wordWrap = 'break-word';
      container.style.color = 'black';
      
      container.innerText = text;
      document.body.appendChild(container);

      const canvas = await html2canvas(container, {
        scale: 2, // Higher resolution for crisp text
        useCORS: true,
        logging: false
      });

      document.body.removeChild(container);

      const imgData = canvas.toDataURL('image/jpeg', 1.0);
      
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4'
      });

      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = pdf.internal.pageSize.getHeight();
      
      // Calculate image dimensions in PDF
      const imgProps = pdf.getImageProperties(imgData);
      const imgWidth = pdfWidth;
      const imgHeight = (imgProps.height * imgWidth) / imgProps.width;

      let heightLeft = imgHeight;
      let position = 0;

      // First page
      pdf.addImage(imgData, 'JPEG', 0, position, imgWidth, imgHeight);
      heightLeft -= pdfHeight;

      // Subsequent pages
      while (heightLeft > 0) {
        position = heightLeft - imgHeight;
        pdf.addPage();
        pdf.addImage(imgData, 'JPEG', 0, position, imgWidth, imgHeight);
        heightLeft -= pdfHeight;
      }

      pdf.save(`${fileName || 'document'}.pdf`);
    } catch (error) {
      console.error('Error generating PDF:', error);
      alert('Failed to generate PDF. Please try again.');
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="h-full flex flex-col animate-in fade-in duration-300">
      <header className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Text to PDF Converter</h1>
        <p className="text-slate-500 text-sm mt-1">Convert your raw text into a clean, formatted PDF document.</p>
      </header>

      <div className="flex-1 bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden flex flex-col">
        <div className="p-4 border-b border-slate-100 bg-slate-50 flex flex-col sm:flex-row gap-4 justify-between items-start sm:items-center">
          <div className="flex items-center space-x-3 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-64">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <FileText size={16} className="text-slate-400" />
              </div>
              <input
                type="text"
                value={fileName}
                onChange={(e) => setFileName(e.target.value)}
                placeholder="File name"
                className="block w-full pl-10 pr-3 py-2 border border-slate-200 rounded-lg text-sm focus:ring-indigo-500 focus:border-indigo-500 bg-white"
              />
            </div>
            <span className="text-slate-500 text-sm font-medium">.pdf</span>
          </div>
          
          <button
            onClick={handleDownload}
            disabled={!text.trim() || isGenerating}
            className="flex items-center justify-center space-x-2 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed w-full sm:w-auto font-medium shadow-sm"
          >
            {isGenerating ? (
              <>
                <Loader2 size={18} className="animate-spin" />
                <span>Generating...</span>
              </>
            ) : (
              <>
                <Download size={18} />
                <span>Download PDF</span>
              </>
            )}
          </button>
        </div>

        <div className="flex-1 p-4 sm:p-6 bg-slate-50/30 flex flex-col">
          <div className="flex-1 relative rounded-xl border border-slate-200 overflow-hidden bg-white shadow-sm focus-within:ring-2 focus-within:ring-indigo-500 focus-within:border-indigo-500 transition-all">
            <div className="absolute top-3 left-3 text-slate-400 pointer-events-none">
              <Type size={18} />
            </div>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Paste or type your text here... It will be converted exactly as written."
              className="w-full h-full p-4 pl-10 resize-none border-none focus:ring-0 text-slate-700 leading-relaxed"
              spellCheck="false"
            />
          </div>
        </div>
      </div>
    </div>
  );
};

export default TextToPdf;
