import React, { useState, useRef, useCallback } from 'react';
import {
  Sparkles,
  Upload,
  Image as ImageIcon,
  Download,
  RotateCcw,
  Loader2,
  CheckCircle2,
  Sliders,
  Eye,
  Columns
} from 'lucide-react';
import { removeGeminiWatermark, ProcessResult } from './utils/watermarkRemover';

export default function App() {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [result, setResult] = useState<ProcessResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [viewMode, setViewMode] = useState<'split' | 'processed' | 'original'>('split');
  const [alphaMax, setAlphaMax] = useState<number>(0.18);
  const [showSettings, setShowSettings] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // File selection handler
  const handleFileChange = (file: File) => {
    if (!file.type.startsWith('image/')) {
      setError('Por favor, selecione um arquivo de imagem válido (PNG, JPEG, WebP).');
      return;
    }
    setError(null);
    setResult(null);
    setSelectedFile(file);

    const reader = new FileReader();
    reader.onload = (e) => {
      setPreviewUrl(e.target?.result as string);
    };
    reader.readAsDataURL(file);
  };

  const onFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      handleFileChange(e.target.files[0]);
    }
  };

  // Drag & drop handlers
  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileChange(e.dataTransfer.files[0]);
    }
  }, []);

  // Process watermark removal
  const handleProcessImage = async () => {
    if (!previewUrl && !selectedFile) return;

    setIsProcessing(true);
    setError(null);

    try {
      const source = selectedFile || previewUrl!;
      // Execute local client-side reverse alpha blending
      const res = await removeGeminiWatermark(source, { alphaMax });
      setResult(res);
    } catch (err: any) {
      console.error('Error processing image:', err);
      setError(err?.message || 'Ocorreu um erro ao processar a imagem.');
    } finally {
      setIsProcessing(false);
    }
  };

  // Download processed image
  const handleDownload = () => {
    if (!result?.processedDataUrl) return;

    const link = document.createElement('a');
    const originalName = selectedFile?.name || 'imagem';
    const nameWithoutExt = originalName.substring(0, originalName.lastIndexOf('.')) || originalName;
    link.download = `${nameWithoutExt}-no-watermark.png`;
    link.href = result.processedDataUrl;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Reset to initial state
  const handleReset = () => {
    setSelectedFile(null);
    setPreviewUrl(null);
    setResult(null);
    setError(null);
    setIsProcessing(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  return (
    <div className="min-h-screen bg-black text-white flex flex-col justify-between relative overflow-x-hidden selection:bg-blue-600 selection:text-white">
      {/* Background Radial Glow */}
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,rgba(37,99,235,0.08)_0%,transparent_70%)] pointer-events-none" />

      {/* Hidden file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={onFileInputChange}
        className="hidden"
      />

      {/* Header */}
      <header className="w-full pt-6 sm:pt-8 px-6 sm:px-12 flex justify-between items-center z-10 max-w-7xl mx-auto">
        <div className="flex items-center space-x-3">
          <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center text-white blue-glow">
            <Sparkles className="w-4 h-4" />
          </div>
          <span className="text-xs sm:text-sm font-semibold tracking-widest uppercase opacity-80 text-neutral-300">
            Local Processing Only
          </span>
        </div>
        <div className="text-[11px] sm:text-xs text-neutral-500 uppercase tracking-widest font-mono">
          Client-Side Engine
        </div>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 flex flex-col items-center justify-center p-4 sm:p-6 md:p-10 max-w-5xl mx-auto w-full z-10">
        {/* Header Branding */}
        <div className="text-center mb-8 sm:mb-10 max-w-xl">
          <h1 className="text-3xl sm:text-4xl font-light tracking-tight text-white mb-3">
            Gemini Watermark Remover
          </h1>
          <p className="text-sm sm:text-base text-neutral-400 font-normal leading-relaxed">
            Remova a marca d'água das imagens do Gemini diretamente no navegador.
          </p>
        </div>

        {/* State 1: Upload / Dropzone */}
        {!previewUrl && !result && (
          <div className="w-full max-w-xl glass-panel p-1.5 rounded-3xl transition-all">
            <div
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`drag-dashed rounded-2xl flex flex-col items-center justify-center py-12 sm:py-16 px-6 sm:px-8 transition-all cursor-pointer group ${
                isDragging ? 'bg-blue-600/10 scale-[1.01]' : 'hover:bg-white/[0.02]'
              }`}
            >
              <div className="w-16 h-16 bg-blue-600/10 rounded-full flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
                <Upload className="w-8 h-8 text-blue-500" />
              </div>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  fileInputRef.current?.click();
                }}
                className="bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-medium px-8 py-3 rounded-xl blue-glow transition-all mb-4 text-sm sm:text-base cursor-pointer"
              >
                Selecionar imagem
              </button>

              <p className="text-neutral-500 text-xs uppercase tracking-widest">
                ou arraste e solte a imagem aqui
              </p>
            </div>
          </div>
        )}

        {/* Error Alert */}
        {error && (
          <div className="mt-4 p-4 glass-panel border-red-500/30 rounded-2xl text-red-300 text-sm max-w-lg w-full text-center">
            {error}
          </div>
        )}

        {/* State 2: Preview & Process Action */}
        {previewUrl && !result && (
          <div className="w-full max-w-2xl glass-panel rounded-3xl p-6 sm:p-8 flex flex-col items-center shadow-2xl">
            <div className="relative w-full max-h-[60vh] overflow-hidden rounded-2xl bg-black/80 border border-neutral-800 flex items-center justify-center mb-4 p-2">
              <img
                src={previewUrl}
                alt="Preview"
                className="max-h-[50vh] w-auto object-contain rounded-lg"
              />
            </div>

            {/* Algorithm Settings Toggle */}
            <div className="w-full mb-6">
              <button
                type="button"
                onClick={() => setShowSettings(!showSettings)}
                className="text-xs text-neutral-400 hover:text-white transition-colors flex items-center gap-1.5 mx-auto"
              >
                <Sliders className="w-3.5 h-3.5 text-blue-500" />
                <span>{showSettings ? 'Ocultar opções do algoritmo' : 'Ajustar intensidade da mesclagem (Reverse Alpha)'}</span>
              </button>

              {showSettings && (
                <div className="mt-3 p-4 rounded-xl bg-neutral-900/90 border border-neutral-800/90 text-left text-xs max-w-md mx-auto space-y-3">
                  <div className="flex justify-between items-center">
                    <span className="text-neutral-300 font-medium">Opacidade Máxima (Alpha)</span>
                    <span className="font-mono text-blue-400 font-bold">{Math.round(alphaMax * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min="0.05"
                    max="0.40"
                    step="0.01"
                    value={alphaMax}
                    onChange={(e) => setAlphaMax(parseFloat(e.target.value))}
                    className="w-full accent-blue-600 cursor-pointer"
                  />
                  <p className="text-[11px] text-neutral-500 leading-normal">
                    O padrão para marcas d'água originais do Gemini/Imagen é <strong className="text-neutral-400">18%</strong>.
                  </p>
                </div>
              )}
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-3 w-full justify-center">
              <button
                type="button"
                onClick={handleProcessImage}
                disabled={isProcessing}
                className="w-full sm:w-auto px-8 py-3.5 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 disabled:bg-blue-900 disabled:opacity-60 text-white font-medium rounded-xl blue-glow transition-all flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed text-sm sm:text-base"
              >
                {isProcessing ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span>Processando...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-5 h-5" />
                    <span>Remover Marca d'Água</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleReset}
                disabled={isProcessing}
                className="w-full sm:w-auto px-6 py-3.5 bg-neutral-900/80 hover:bg-neutral-800 active:bg-neutral-700 disabled:opacity-50 text-neutral-300 font-medium rounded-xl border border-neutral-800 transition-colors text-sm sm:text-base cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          </div>
        )}

        {/* State 3: Results Display */}
        {result && (
          <div className="w-full max-w-4xl glass-panel rounded-3xl p-6 sm:p-8 flex flex-col items-center shadow-2xl">
            {/* View Mode Controls for Desktop/Mobile */}
            <div className="flex items-center justify-between w-full mb-6 pb-4 border-b border-neutral-800/60">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                <span className="text-sm sm:text-base font-medium text-neutral-200">
                  Processamento concluído
                </span>
              </div>

              {/* Toggle View Mode */}
              <div className="flex bg-neutral-900/80 p-1 rounded-xl border border-neutral-800 text-xs sm:text-sm">
                <button
                  type="button"
                  onClick={() => setViewMode('split')}
                  className={`px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer flex items-center gap-1.5 ${
                    viewMode === 'split'
                      ? 'bg-blue-600 text-white blue-glow'
                      : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  <Columns className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Lado a Lado</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('processed')}
                  className={`px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer flex items-center gap-1.5 ${
                    viewMode === 'processed'
                      ? 'bg-blue-600 text-white blue-glow'
                      : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Resultado</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('original')}
                  className={`px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer flex items-center gap-1.5 ${
                    viewMode === 'original'
                      ? 'bg-blue-600 text-white blue-glow'
                      : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>Original</span>
                </button>
              </div>
            </div>

            {/* Images Container */}
            <div className="w-full mb-8">
              {viewMode === 'split' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 w-full">
                  {/* Original Image */}
                  <div className="flex flex-col items-center bg-black/70 border border-neutral-800/80 rounded-2xl p-3">
                    <span className="text-xs font-medium text-neutral-400 mb-2 self-start px-2">
                      Imagem original
                    </span>
                    <div className="relative w-full max-h-[50vh] overflow-hidden flex items-center justify-center rounded-xl bg-neutral-950">
                      <img
                        src={result.originalDataUrl}
                        alt="Original"
                        className="max-h-[45vh] w-auto object-contain rounded"
                      />
                    </div>
                  </div>

                  {/* Processed Image */}
                  <div className="flex flex-col items-center bg-black/70 border border-neutral-800/80 rounded-2xl p-3">
                    <span className="text-xs font-medium text-blue-400 mb-2 self-start px-2 flex items-center gap-1">
                      Imagem processada
                    </span>
                    <div className="relative w-full max-h-[50vh] overflow-hidden flex items-center justify-center rounded-xl bg-neutral-950">
                      <img
                        src={result.processedDataUrl}
                        alt="Processada sem marca d'água"
                        className="max-h-[45vh] w-auto object-contain rounded"
                      />
                    </div>
                  </div>
                </div>
              )}

              {viewMode === 'processed' && (
                <div className="flex flex-col items-center bg-black/70 border border-neutral-800/80 rounded-2xl p-4 w-full">
                  <span className="text-xs font-medium text-blue-400 mb-3 self-start px-2">
                    Imagem processada (Sem marca d'água)
                  </span>
                  <div className="relative w-full max-h-[65vh] overflow-hidden flex items-center justify-center rounded-xl bg-neutral-950">
                    <img
                      src={result.processedDataUrl}
                      alt="Processada sem marca d'água"
                      className="max-h-[60vh] w-auto object-contain rounded-lg shadow-2xl"
                    />
                  </div>
                </div>
              )}

              {viewMode === 'original' && (
                <div className="flex flex-col items-center bg-black/70 border border-neutral-800/80 rounded-2xl p-4 w-full">
                  <span className="text-xs font-medium text-neutral-400 mb-3 self-start px-2">
                    Imagem original
                  </span>
                  <div className="relative w-full max-h-[65vh] overflow-hidden flex items-center justify-center rounded-xl bg-neutral-950">
                    <img
                      src={result.originalDataUrl}
                      alt="Original"
                      className="max-h-[60vh] w-auto object-contain rounded-lg"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col sm:flex-row items-center gap-3 w-full justify-center">
              <button
                type="button"
                onClick={handleDownload}
                className="w-full sm:w-auto px-8 py-3.5 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-medium rounded-xl blue-glow transition-all flex items-center justify-center gap-2 cursor-pointer text-sm sm:text-base"
              >
                <Download className="w-5 h-5" />
                <span>Baixar imagem</span>
              </button>

              <button
                type="button"
                onClick={handleReset}
                className="w-full sm:w-auto px-6 py-3.5 bg-neutral-900/80 hover:bg-neutral-800 active:bg-neutral-700 text-neutral-300 font-medium rounded-xl border border-neutral-800 transition-colors flex items-center justify-center gap-2 text-sm sm:text-base cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Nova imagem</span>
              </button>
            </div>
          </div>
        )}

        {/* System Badges */}
        <div className="mt-10 sm:mt-12 flex flex-wrap justify-center gap-6 sm:gap-12 opacity-60">
          <div className="flex items-center space-x-2">
            <div className="w-2 h-2 rounded-full bg-emerald-500" />
            <span className="text-[10px] uppercase tracking-wider font-bold text-neutral-300">
              Sem Backend
            </span>
          </div>
          <div className="flex items-center space-x-2">
            <div className="w-2 h-2 rounded-full bg-emerald-500" />
            <span className="text-[10px] uppercase tracking-wider font-bold text-neutral-300">
              Privacidade Total
            </span>
          </div>
          <div className="flex items-center space-x-2">
            <div className="w-2 h-2 rounded-full bg-emerald-500" />
            <span className="text-[10px] uppercase tracking-wider font-bold text-neutral-300">
              Reverse Alpha Blending
            </span>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="w-full py-6 px-6 sm:px-12 flex flex-col sm:flex-row justify-between items-center z-10 max-w-7xl mx-auto border-t border-neutral-900/60 text-neutral-500 text-xs gap-3">
        <p className="text-[10px] text-neutral-500 uppercase leading-relaxed tracking-wider text-center sm:text-left">
          Processamento local via Client-Side Logic. As imagens nunca saem do seu computador.
        </p>
        <div className="flex flex-col sm:items-end text-center sm:text-right">
          <span className="text-[10px] text-neutral-600 uppercase tracking-tighter">Status do Sistema</span>
          <span className="text-[11px] text-blue-500 font-mono">Pronto para upload</span>
        </div>
      </footer>
    </div>
  );
}
