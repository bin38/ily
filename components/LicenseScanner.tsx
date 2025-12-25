import React, { useState } from 'react';
import { analyzeMedia } from '../services/geminiService';

const LicenseScanner: React.FC = () => {
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [fileType, setFileType] = useState<'image' | 'video' | null>(null);
  const [analysis, setAnalysis] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      // Basic validation
      if (file.size > 20 * 1024 * 1024) {
        alert("文件过大，请上传小于 20MB 的文件。");
        return;
      }

      const type = file.type.startsWith('video/') ? 'video' : 'image';
      setFileType(type);

      const reader = new FileReader();
      reader.onloadend = () => {
        setSelectedFile(reader.result as string);
        setAnalysis(null); // Reset analysis
      };
      reader.readAsDataURL(file);
    }
  };

  const handleAnalyze = async () => {
    if (!selectedFile) return;

    setIsAnalyzing(true);
    // Extract base64 data without prefix
    const base64Data = selectedFile.split(',')[1];
    const mimeType = selectedFile.split(';')[0].split(':')[1];

    const result = await analyzeMedia(base64Data, mimeType);
    setAnalysis(result);
    setIsAnalyzing(false);
  };

  return (
    <div className="max-w-4xl mx-auto animate-fadeIn">
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="p-8 border-b border-slate-100">
           <h2 className="text-xl font-bold text-slate-800 mb-2">智能媒体分析</h2>
           <p className="text-slate-500">上传授权合同照片或<span className="font-bold text-indigo-600">操作录屏视频</span>。Gemini 3 Pro 将自动提取关键信息。</p>
        </div>

        <div className="p-8 grid grid-cols-1 md:grid-cols-2 gap-8">
            {/* Upload Area */}
            <div className="space-y-4">
                <div className="border-2 border-dashed border-slate-300 rounded-xl p-8 text-center hover:bg-slate-50 transition-colors relative h-80 flex flex-col items-center justify-center overflow-hidden">
                    <input 
                        type="file" 
                        accept="image/*,video/*" 
                        onChange={handleFileUpload}
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                    />
                    {!selectedFile ? (
                        <div className="space-y-2 pointer-events-none">
                            <div className="mx-auto w-12 h-12 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center">
                                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" /></svg>
                            </div>
                            <p className="text-sm font-medium text-slate-600">点击上传图片或视频</p>
                            <p className="text-xs text-slate-400">支持 PNG, JPG, MP4, WEBM</p>
                        </div>
                    ) : (
                        <div className="relative w-full h-full flex items-center justify-center bg-black/5">
                           {fileType === 'video' ? (
                             <video src={selectedFile} controls className="max-w-full max-h-full rounded-lg shadow-sm" />
                           ) : (
                             <img src={selectedFile} alt="Preview" className="max-w-full max-h-full object-contain rounded-lg shadow-sm" />
                           )}
                           <div className="absolute top-2 right-2 bg-black/50 text-white text-xs px-2 py-1 rounded z-20 pointer-events-none">
                             {fileType === 'video' ? 'Video' : 'Image'}
                           </div>
                        </div>
                    )}
                </div>

                <button 
                    onClick={handleAnalyze}
                    disabled={!selectedFile || isAnalyzing}
                    className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 text-white py-3 rounded-xl font-medium transition-colors flex justify-center items-center gap-2"
                >
                    {isAnalyzing ? (
                        <>
                          <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                          </svg>
                          AI 分析中...
                        </>
                    ) : (
                        <>
                          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19.428 15.428a2 2 0 00-1.022-.547l-2.384-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z" /></svg>
                          开始分析
                        </>
                    )}
                </button>
            </div>

            {/* Results Area */}
            <div className="bg-slate-50 rounded-xl border border-slate-100 p-6 flex flex-col h-full min-h-[300px]">
                <h3 className="text-sm font-bold text-slate-500 uppercase tracking-wider mb-4 flex items-center justify-between">
                  <span>AI 分析结果</span>
                  {analysis && <span className="text-xs bg-green-100 text-green-700 px-2 py-1 rounded">完成</span>}
                </h3>
                <div className="flex-1 overflow-y-auto max-h-[400px]">
                    {analysis ? (
                        <div className="prose prose-sm text-slate-700 whitespace-pre-wrap">
                            {analysis}
                        </div>
                    ) : (
                        <div className="h-full flex flex-col items-center justify-center text-slate-400 text-sm italic gap-2">
                            <svg className="w-10 h-10 opacity-20" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
                            <span>上传并分析后，结果将显示在这里。</span>
                        </div>
                    )}
                </div>
            </div>
        </div>
      </div>
    </div>
  );
};

export default LicenseScanner;