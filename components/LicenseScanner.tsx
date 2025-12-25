import React, { useState } from 'react';
import { analyzeLicenseImage } from '../services/geminiService';

const LicenseScanner: React.FC = () => {
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setSelectedImage(reader.result as string);
        setAnalysis(null); // Reset analysis
      };
      reader.readAsDataURL(file);
    }
  };

  const handleAnalyze = async () => {
    if (!selectedImage) return;

    setIsAnalyzing(true);
    // Extract base64 data without prefix
    const base64Data = selectedImage.split(',')[1];
    const mimeType = selectedImage.split(';')[0].split(':')[1];

    const result = await analyzeLicenseImage(base64Data, mimeType);
    setAnalysis(result);
    setIsAnalyzing(false);
  };

  return (
    <div className="max-w-4xl mx-auto animate-fadeIn">
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="p-8 border-b border-slate-100">
           <h2 className="text-xl font-bold text-slate-800 mb-2">智能文档扫描</h2>
           <p className="text-slate-500">上传授权合同或技术文档的照片。Gemini 将自动提取关键信息。</p>
        </div>

        <div className="p-8 grid grid-cols-1 md:grid-cols-2 gap-8">
            {/* Upload Area */}
            <div className="space-y-4">
                <div className="border-2 border-dashed border-slate-300 rounded-xl p-8 text-center hover:bg-slate-50 transition-colors relative">
                    <input 
                        type="file" 
                        accept="image/*" 
                        onChange={handleImageUpload}
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                    />
                    {!selectedImage ? (
                        <div className="space-y-2 pointer-events-none">
                            <div className="mx-auto w-12 h-12 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center">
                                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
                            </div>
                            <p className="text-sm font-medium text-slate-600">点击或拖拽上传</p>
                            <p className="text-xs text-slate-400">支持 PNG, JPG, WEBP</p>
                        </div>
                    ) : (
                        <div className="relative h-64 w-full">
                           <img src={selectedImage} alt="Preview" className="w-full h-full object-contain" />
                        </div>
                    )}
                </div>

                <button 
                    onClick={handleAnalyze}
                    disabled={!selectedImage || isAnalyzing}
                    className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 text-white py-3 rounded-xl font-medium transition-colors flex justify-center items-center gap-2"
                >
                    {isAnalyzing ? (
                        <>处理中...</>
                    ) : (
                        <>分析文档</>
                    )}
                </button>
            </div>

            {/* Results Area */}
            <div className="bg-slate-50 rounded-xl border border-slate-100 p-6 flex flex-col h-full min-h-[300px]">
                <h3 className="text-sm font-bold text-slate-500 uppercase tracking-wider mb-4">AI 分析结果</h3>
                <div className="flex-1">
                    {analysis ? (
                        <div className="prose prose-sm text-slate-700 whitespace-pre-wrap">
                            {analysis}
                        </div>
                    ) : (
                        <div className="h-full flex items-center justify-center text-slate-400 text-sm italic">
                            分析结果将显示在这里。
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