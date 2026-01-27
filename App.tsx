
import React, { useState, useEffect } from 'react';
import { BrainCircuit, RefreshCw, Link, Link2Off, LayoutGrid, Layers, BarChart3, History as HistoryIcon, Zap, FileUp, ExternalLink, Settings2 } from 'lucide-react';
import { DashboardData, DataRow, ViewMode, HistoryEntry } from './types';
import Dashboard from './components/Dashboard';
import { analyzeDataWithGemini } from './services/geminiService';

const DEFAULT_API_SHEET_URL = "https://docs.google.com/spreadsheets/d/15oD6AxYq-PXl5Rk5A-Mly-ESEdcb5BN3gSsoVO9k2xQ/edit?usp=sharing";
const SYNC_WEBHOOK_URL = "https://nen.auto-jornada.space/webhook/sincronizar";

const Logo = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-layers2-icon lucide-layers-2">
    <path d="M13 13.74a2 2 0 0 1-2 0L2.5 8.87a1 1 0 0 1 0-1.74L11 2.26a2 2 0 0 1 2 0l8.5 4.87a1 1 0 0 1 0 1.74z"/>
    <path d="m20 14.285 1.5.845a1 1 0 0 1 0 1.74L13 21.74a2 2 0 0 1-2 0l-8.5-4.87a1 1 0 0 1 0-1.74l1.5-.845"/>
  </svg>
);

const FolderSyncIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-folder-sync">
    <path d="M9 20H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H20a2 2 0 0 1 2 2v.5"/>
    <path d="M12 10v4h4"/>
    <path d="m12 14 1.535-1.605a5 5 0 0 1 8 1.5"/>
    <path d="M22 22v-4h-4"/>
    <path d="m22 18-1.535 1.605a5 5 0 0 1-8-1.5"/>
  </svg>
);

const TabButton = ({ active, onClick, label, icon }: { active: boolean, onClick: () => void, label: string, icon: React.ReactNode }) => (
  <button 
    onClick={onClick} 
    className={`flex items-center px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${
      active 
        ? 'bg-indigo-600 text-white shadow-md' 
        : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100/50'
    }`}
  >
    {icon} 
    <span className="hidden lg:inline ml-2">{label}</span>
  </button>
);

const App: React.FC = () => {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(false);
  const [insights, setInsights] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [sheetUrl, setSheetUrl] = useState('');
  const [viewMode, setViewMode] = useState<ViewMode>('central');
  const [history, setHistory] = useState<HistoryEntry[]>(() => {
    const saved = localStorage.getItem('utmdash_history');
    return saved ? JSON.parse(saved) : [];
  });
  const [linkedFilters, setLinkedFilters] = useState<boolean>(() => {
    const saved = localStorage.getItem('utmdash_linked_filters');
    return saved === null ? true : saved === 'true';
  });

  useEffect(() => {
    localStorage.setItem('utmdash_linked_filters', linkedFilters.toString());
  }, [linkedFilters]);

  useEffect(() => {
    localStorage.setItem('utmdash_history', JSON.stringify(history));
  }, [history]);

  const addToHistory = (newData: DashboardData, sourceName: string) => {
    const faturamentoHeader = newData.headers.find(h => h.toLowerCase().includes('valor') || h.toLowerCase().includes('faturamento')) || '';
    const totalFat = newData.rows.reduce((acc, row) => acc + (Number(row[faturamentoHeader]) || 0), 0);
    
    const newEntry: HistoryEntry = {
      id: crypto.randomUUID(),
      name: sourceName,
      timestamp: Date.now(),
      data: newData,
      stats: {
        vendas: newData.rows.length,
        faturamento: totalFat
      }
    };
    setHistory(prev => [newEntry, ...prev].slice(0, 10)); // Mantém os últimos 10
  };

  const deleteFromHistory = (id: string) => {
    setHistory(prev => prev.filter(item => item.id !== id));
  };

  const loadFromHistory = (entry: HistoryEntry) => {
    setData(entry.data);
    setInsights(null);
    setViewMode('central');
  };

  const handleSyncWebhook = async () => {
    try {
      await fetch(SYNC_WEBHOOK_URL, { 
        method: 'POST',
        mode: 'no-cors'
      });
    } catch (e) {
      console.error("Webhook trigger error:", e);
    } finally {
      window.location.reload();
    }
  };

  const parseCSV = (csvText: string, layoutType: 'standard' | 'alternative' = 'standard') => {
    const lines = csvText.split(/\r?\n/).filter(line => line.trim() !== '');
    if (lines.length === 0) return null;

    let headers = lines[0].split(',').map(h => h.trim().replace(/^"|"$/g, ''));
    
    // Se for layout alternativo, garantimos que os headers tenham nomes que o Dashboard reconheça
    // ou simplesmente confiamos nos índices depois. No App.tsx apenas extraímos.
    
    const cleanAndParse = (val: string) => {
      if (val === undefined || val === null || val.trim() === '') return '';
      let cleaned = val.trim().replace(/^"|"$/g, '');
      if (cleaned.includes('R$') || cleaned.includes('%') || /^-?[\d\.]+,[\d]+$/.test(cleaned)) {
        cleaned = cleaned.replace('R$', '').replace('%', '').replace(/\s/g, '');
        if (cleaned.includes(',') && cleaned.includes('.')) {
          cleaned = cleaned.replace(/\./g, '').replace(',', '.');
        } else if (cleaned.includes(',')) {
          cleaned = cleaned.replace(',', '.');
        }
      }
      const num = Number(cleaned);
      return !isNaN(num) && cleaned !== '' ? num : cleaned;
    };

    const rows = lines.slice(1).map(line => {
      const values = line.split(/,(?=(?:(?:[^"]*"){2})*[^"]*$)/).map(v => v.trim());
      const row: DataRow = {};
      headers.forEach((header, index) => {
        row[header] = cleanAndParse(values[index] || '');
      });
      return row;
    });

    const types: Record<string, 'number' | 'string'> = {};
    headers.forEach(header => {
      const firstVal = rows.find(r => r[header] !== undefined && r[header] !== '' && typeof r[header] === 'number')?.[header];
      types[header] = typeof firstVal === 'number' ? 'number' : 'string';
    });

    return { headers, rows, types, layoutType };
  };

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setLoading(true);
    const reader = new FileReader();
    reader.onload = (e) => {
      const text = e.target?.result as string;
      const parsed = parseCSV(text);
      if (parsed) {
        setData(parsed);
        addToHistory(parsed, file.name);
      }
      setLoading(false);
    };
    reader.readAsText(file);
  };

  const loadFromUrl = async (customUrl?: string, layoutType: 'standard' | 'alternative' = 'standard') => {
    const targetInput = customUrl || sheetUrl;
    if (!targetInput) return;
    
    setLoading(true);
    try {
      let csvUrl = targetInput;
      if (targetInput.includes('/edit')) {
        csvUrl = targetInput.replace(/\/edit.*$/, '/export?format=csv');
      } else if (!targetInput.includes('/export?format=csv')) {
        csvUrl = targetInput.endsWith('/') ? `${targetInput}export?format=csv` : `${targetInput}/export?format=csv`;
      }

      const response = await fetch(csvUrl);
      const csvText = await response.text();
      const parsed = parseCSV(csvText, layoutType);
      if (parsed) {
        setData(parsed);
        addToHistory(parsed, customUrl ? "Integração API" : `Planilha (${layoutType === 'alternative' ? 'Layout B' : 'Link'})`);
      }
    } catch (error) {
      alert("Erro ao carregar link. Certifique-se de que a planilha está 'Publicada na Web' como CSV.");
    } finally {
      setLoading(false);
    }
  };

  const generateAIInsights = async () => {
    if (!data) return;
    setAnalyzing(true);
    const result = await analyzeDataWithGemini(data);
    setInsights(result);
    setAnalyzing(false);
  };

  const handleLogoClick = () => {
    setViewMode('central');
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <div className="fixed top-0 left-0 right-0 z-50 px-4 py-3 sm:px-6">
        <header className="max-w-full mx-auto bg-white/80 backdrop-blur-xl border border-white/20 shadow-xl rounded-[24px] h-16 flex items-center justify-between px-6 transition-all">
          <div 
            className="flex items-center space-x-3 cursor-pointer group transition-all shrink-0"
            onClick={handleLogoClick}
          >
            <div className="p-2 bg-[#4F46E5] rounded-xl shadow-indigo-200 shadow-lg text-white group-hover:scale-110 transition-transform">
              <Logo />
            </div>
            <h1 className="text-lg font-black text-slate-800 tracking-tighter uppercase hidden sm:block">utmdash</h1>
          </div>

          {data && (
            <div className="flex bg-slate-100/50 p-1 rounded-2xl items-center mx-4 overflow-hidden">
              <TabButton active={viewMode === 'central'} onClick={() => setViewMode('central')} label="Análise Central" icon={<LayoutGrid className="w-4 h-4" />} />
              <TabButton active={viewMode === 'utmdash'} onClick={() => setViewMode('utmdash')} label="UTM DASH" icon={<Layers className="w-4 h-4" />} />
              <TabButton active={viewMode === 'graphs'} onClick={() => setViewMode('graphs')} label="Gráficos" icon={<BarChart3 className="w-4 h-4" />} />
              <TabButton active={viewMode === 'history'} onClick={() => setViewMode('history')} label="Histórico" icon={<HistoryIcon className="w-4 h-4" />} />
            </div>
          )}

          <div className="flex items-center space-x-2 sm:space-x-4 shrink-0">
            <div className="hidden md:flex items-center space-x-2">
              <button 
                onClick={() => setLinkedFilters(!linkedFilters)}
                className={`relative w-12 h-6 rounded-full transition-all duration-300 flex items-center px-1 ${linkedFilters ? 'bg-emerald-500' : 'bg-rose-500'}`}
                title={linkedFilters ? 'Filtros Vinculados' : 'Filtros Desvinculados'}
              >
                <div className={`w-4 h-4 bg-white rounded-full shadow-md transform transition-transform duration-300 flex items-center justify-center ${linkedFilters ? 'translate-x-6' : 'translate-x-0'}`}>
                  {linkedFilters ? <Link className="w-2.5 h-2.5 text-emerald-600" /> : <Link2Off className="w-2.5 h-2.5 text-rose-600" />}
                </div>
              </button>
            </div>

            <div className="flex space-x-2">
              <button
                onClick={handleSyncWebhook}
                title="Sincronizar Dados"
                className="p-2.5 bg-[#4F46E5] text-white rounded-xl shadow-md shadow-indigo-100 hover:bg-[#4338CA] transition-all hover:scale-105"
              >
                <FolderSyncIcon />
              </button>

              {data && (
                <button
                  onClick={generateAIInsights}
                  disabled={analyzing}
                  className="inline-flex items-center p-2 sm:px-4 sm:py-2 bg-indigo-600 text-white rounded-xl text-[10px] font-black uppercase hover:bg-indigo-700 transition-all disabled:opacity-50 shadow-md shadow-indigo-100"
                >
                  <BrainCircuit className="w-4 h-4 sm:mr-2" />
                  <span className="hidden sm:inline">{analyzing ? 'Analisando...' : 'Insights'}</span>
                </button>
              )}
              
              <button onClick={() => { setData(null); setInsights(null); setViewMode('central'); }} className="p-2.5 text-slate-400 hover:text-indigo-600 transition-colors bg-slate-100 rounded-xl">
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>
          </div>
        </header>
      </div>

      <main className="max-w-full mx-auto px-4 pt-24 pb-12 sm:px-6 lg:px-8">
        {!data ? (
          <div className="max-w-3xl mx-auto">
            <div className="bg-white rounded-[48px] border border-slate-100 shadow-2xl overflow-hidden p-10 sm:p-16 flex flex-col items-center">
              
              <div className="text-center mb-10">
                <h2 className="text-4xl font-black mb-4 text-slate-900 tracking-tighter leading-none">
                  utmdash & Perfect Pay
                </h2>
                <p className="text-slate-500 text-lg font-medium max-w-md mx-auto leading-relaxed">
                  Análise de ROI e Gestão de Tráfego nativa para relatórios multimarcas.
                </p>
              </div>

              <div className="w-full max-w-md space-y-3 mb-10">
                <button
                  onClick={() => loadFromUrl(DEFAULT_API_SHEET_URL)}
                  disabled={loading}
                  className="w-full py-6 bg-[#4F46E5] text-white font-black text-lg rounded-[24px] hover:bg-[#4338CA] hover:scale-[1.02] transition-all flex items-center justify-center shadow-2xl shadow-indigo-200 disabled:opacity-50 uppercase tracking-widest gap-3"
                >
                  <Zap className="w-6 h-6 fill-white" />
                  {loading ? 'SINCRONIZANDO...' : 'CONECTAR COM API'}
                </button>
                
                <button
                  onClick={() => loadFromUrl(undefined, 'alternative')}
                  disabled={loading || !sheetUrl}
                  className="w-full py-4 bg-emerald-600 text-white font-black text-xs rounded-[20px] hover:bg-emerald-700 hover:scale-[1.01] transition-all flex items-center justify-center shadow-lg shadow-emerald-100 disabled:opacity-50 uppercase tracking-widest gap-2"
                >
                  <Settings2 className="w-4 h-4" />
                  Importar Layout Alternativo
                </button>
              </div>

              <div className="w-full max-w-md relative flex items-center py-6 mb-6">
                <div className="flex-grow border-t border-slate-100"></div>
                <span className="flex-shrink mx-4 text-[10px] font-black uppercase tracking-[0.2em] text-slate-300 bg-white px-2">
                  OUTROS MÉTODOS
                </span>
                <div className="flex-grow border-t border-slate-100"></div>
              </div>

              <div className="w-full max-w-md flex flex-col sm:flex-row gap-3 mb-6">
                <input
                  type="text"
                  placeholder="https://docs.google.com/spreadsheets/..."
                  className="flex-1 px-6 py-5 bg-slate-50 border border-slate-100 rounded-[20px] focus:ring-2 focus:ring-indigo-500 outline-none transition-all font-medium text-sm text-slate-600 truncate placeholder:text-slate-300"
                  value={sheetUrl}
                  onChange={(e) => setSheetUrl(e.target.value)}
                />
                <button
                  onClick={() => loadFromUrl()}
                  disabled={loading || !sheetUrl}
                  className="px-8 py-5 bg-slate-900 text-white font-black text-xs uppercase tracking-widest rounded-[20px] hover:bg-black transition-all disabled:opacity-50 shadow-lg shadow-slate-100"
                >
                  IMPORTAR
                </button>
              </div>

              <label className="w-full max-w-md flex flex-col items-center justify-center h-28 border-2 border-indigo-100 border-dashed rounded-[24px] cursor-pointer bg-indigo-50/20 hover:bg-indigo-50 transition-all group mb-12">
                <span className="text-xs font-black text-indigo-500 uppercase tracking-[0.15em] group-hover:scale-105 transition-transform">
                  ENVIAR ARQUIVO LOCAL (.CSV)
                </span>
                <input type="file" className="hidden" accept=".csv" onChange={handleFileUpload} />
              </label>
              
              {history.length > 0 && (
                <div className="w-full max-w-md text-left">
                  <h4 className="text-[10px] font-black uppercase text-slate-300 tracking-[0.2em] mb-6 px-1">ÚLTIMOS IMPORTADOS</h4>
                  <div className="space-y-4">
                    {history.slice(0, 3).map(item => (
                      <div key={item.id} className="flex items-center justify-between p-5 bg-white border border-slate-100 rounded-[24px] group hover:border-indigo-200 transition-all shadow-sm">
                        <div className="flex flex-col">
                          <span className="text-sm font-black text-slate-700 mb-0.5">{item.name}</span>
                          <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                            {new Date(item.timestamp).toLocaleDateString()} • {item.stats.vendas} registros
                          </span>
                        </div>
                        <div className="flex items-center space-x-3">
                           <button 
                            onClick={() => loadFromHistory(item)}
                            className="px-6 py-2.5 bg-indigo-600 text-white text-[10px] font-black uppercase tracking-widest rounded-xl hover:bg-indigo-700 transition-all shadow-md shadow-indigo-100"
                          >
                            ABRIR
                          </button>
                          <button 
                            onClick={() => deleteFromHistory(item.id)}
                            className="p-2 text-slate-300 hover:text-indigo-600 transition-colors"
                          >
                            <RefreshCw className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {insights && (
              <div className="bg-indigo-950 rounded-[32px] p-8 text-white shadow-2xl animate-in fade-in slide-in-from-top-4 duration-500 border border-white/10 mx-auto max-w-full">
                <h3 className="text-xl font-black mb-4 flex items-center text-indigo-400"><BrainCircuit className="w-6 h-6 mr-2" /> ESTRATÉGIA IA</h3>
                <div className="prose prose-invert max-w-none text-indigo-100 font-medium whitespace-pre-line">{insights}</div>
              </div>
            )}
            <Dashboard 
              data={data} 
              viewMode={viewMode} 
              setViewMode={setViewMode} 
              linkedFilters={linkedFilters}
              history={history}
              onLoadFromHistory={loadFromHistory}
              onDeleteFromHistory={deleteFromHistory}
            />
          </div>
        )}
      </main>
    </div>
  );
};

export default App;