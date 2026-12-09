import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { APPLE_SPRING_UI } from "../lib/motion";
import { Sparkles, TrendingUp, Coins, ShieldCheck, AlertTriangle, AlertCircle, RefreshCw, ChevronRight, Calculator, PieChart as ChartIcon } from "lucide-react";
import { api } from "../lib/api";
import { supabase } from "../lib/supabase";
import { LogoLoader } from "./ui/LogoLoader";

export function AiCfoReport() {
  const [loading, setLoading] = useState(true);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditResult, setAuditResult] = useState<string | null>(null);
  const [errorStatus, setErrorStatus] = useState<string | null>(null);

  // Core metrics calculated from DB
  const [financials, setFinancials] = useState({
    totalIncome: 0,
    totalExpense: 0,
    netBalance: 0,
    healthScore: 75,
    burnRate: 0,
    overdueCount: 0,
    overdueAmount: 0,
  });

  const loadData = async () => {
    try {
      setLoading(true);
      const [invoices, expenses] = await Promise.all([
        api.getInvoices(),
        api.getExpenses(),
      ]);

      const now = new Date();
      let incomeSum = 0;
      let expSum = 0;
      let overCount = 0;
      let overAmt = 0;

      // Calculate paid invoices as income
      (invoices || []).forEach((inv: any) => {
        const amt = Number(inv.amount) || 0;
        const status = (inv.status || "").toUpperCase();
        const isPastDue = inv.dueDate && new Date(inv.dueDate) < now;

        if (status === "PAID") {
          incomeSum += amt;
        } else if (status === "OVERDUE" || (status !== "PAID" && isPastDue)) {
          overCount++;
          overAmt += amt;
        }
      });

      // Calculate all expenses
      (expenses || []).forEach((exp: any) => {
        expSum += Number(exp.amount) || 0;
      });

      const net = incomeSum - expSum;

      // Dynamic Health Score formula
      // Starts at 50, scales with profitability and scales down with overdue ratio
      let score = 55;
      
      const profitRatio = incomeSum > 0 ? (net / incomeSum) : 0;
      if (profitRatio > 0.4) score += 25;
      else if (profitRatio > 0.2) score += 15;
      else if (profitRatio > 0) score += 8;
      else score -= 15; // Net negative drag

      const overdueRatio = incomeSum > 0 ? (overAmt / incomeSum) : 0;
      if (overdueRatio > 0.3) score -= 15;
      else if (overdueRatio > 0.1) score -= 5;
      else if (overdueRatio < 0.05 && incomeSum > 0) score += 10;

      // Keep within realistic bounds
      const finalScore = Math.min(100, Math.max(20, score));

      // Calculate monthly burn rate based on expenses
      // If we don't have months, we take overall expenses divided by 2 as an estimate,
      // or simply reflect the total operating expenses grouped.
      const estimatedBurnRate = expSum > 0 ? Math.round(expSum / 2) : 0;

      setFinancials({
        totalIncome: incomeSum,
        totalExpense: expSum,
        netBalance: net,
        healthScore: finalScore,
        burnRate: estimatedBurnRate || Math.round(expSum * 0.4),
        overdueCount: overCount,
        overdueAmount: overAmt,
      });
      setErrorStatus(null);
    } catch (err: any) {
      console.error("CFO Report failed to sync metrics:", err);
      setErrorStatus("Could not calculate live CFO metrics.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const triggerAiAudit = async () => {
    if (auditLoading) return;
    setAuditLoading(true);
    setErrorStatus(null);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token || '';

      const response = await fetch("/api/treasury/cfo-audit", {
        method: "POST",
        headers: { 
          "Content-Type": "application/json",
          "Authorization": token ? `Bearer ${token}` : ""
        },
        body: JSON.stringify(financials),
      });

      if (!response.ok) {
        let errText = "";
        try {
          const errData = await response.json();
          errText = errData.error || errData.details || "";
        } catch (_) {
          errText = await response.text();
        }
        throw new Error(errText || `Server responded with status ${response.status}`);
      }

      const data = await response.json();
      if (!data.success) {
        throw new Error(data.error || "Failed to contact AI CFO service.");
      }

      setAuditResult(data.audit);
    } catch (err: any) {
      console.error("AI CFO Audit Error:", err);
      setErrorStatus("AI CFO Report service is currently starting. Please try again in a few seconds.");
    } finally {
      setAuditLoading(false);
    }
  };

  const getHealthLevel = (score: number) => {
    if (score >= 80) return { label: "Excellent", color: "text-blue-700 bg-blue-50 border-blue-200" };
    if (score >= 50) return { label: "Stable Health", color: "text-amber-700 bg-amber-50 border-amber-250" };
    return { label: "Attention Necessary", color: "text-rose-700 bg-rose-50 border-rose-200" };
  };

  const statusStyle = getHealthLevel(financials.healthScore);

  // Micro markdown formatter specifically designed to produce neat bullet lists
  function renderBullets(text: string) {
    return text.split("\n").map((line, idx) => {
      let clean = line.trim();
      if (clean.startsWith("* ") || clean.startsWith("- ")) {
        clean = clean.substring(2);
      } else if (clean.match(/^\d+\.\s*/)) {
        clean = clean.replace(/^\d+\.\s*/, "");
      }
      if (!clean) return null;

      // Handle raw double asterisks for bold within lines
      const parts = clean.split(/(\*\*.*?\*\*)/g);
      const elements = parts.map((part, pIdx) => {
        if (part.startsWith("**") && part.endsWith("**")) {
          return <strong key={pIdx} className="font-semibold text-blue-950">{part.slice(2, -2)}</strong>;
        }
        return part;
      });

      return (
        <li key={idx} className="flex gap-2.5 items-start text-xs text-slate-700 leading-relaxed font-normal">
          <span className="h-1.5 w-1.5 rounded-full bg-blue-500 mt-1.5 grow-0 shrink-0" />
          <span className="flex-1">{elements}</span>
        </li>
      );
    }).filter(Boolean);
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[40vh] glass-card rounded-3xl p-6">
        <LogoLoader className="w-16 h-16 text-slate-800" />
        <p className="mt-4 text-sm font-medium text-slate-500 animate-pulse">Loading report...</p>
      </div>
    );
  }

  return (
    <div className="glass-card rounded-3xl overflow-hidden" id="ai-cfo-report-widget">
      {/* Widget Header with clean layout and negative space */}
      <div className="p-5 sm:p-6 pb-4 border-b border-blue-50 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-2xl bg-blue-50 flex items-center justify-center border border-blue-100 text-amber-600">
            <Coins className="w-5 h-5 shadow-blue-100" />
          </div>
          <div>
            <h3 className="font-bold text-slate-900 tracking-tight text-sm sm:text-base flex items-center gap-1.5">
              <span>AI CFO Report & Cashflow Audit</span>
              <span className="bg-blue-50 text-blue-700 text-[9px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider border border-blue-100">CFO Audit</span>
            </h3>
            <p className="text-[11px] text-slate-500 font-medium">Real-time profitability tracking & reserve indicators</p>
          </div>
        </div>

        {/* Sync Indicator */}
        <button 
          onClick={loadData}
          title="Recalculate live financial metrics"
          className="flex items-center gap-1 text-[11px] font-bold text-blue-700 bg-blue-50/50 hover:bg-blue-50 border border-blue-100/60 px-3 py-1.5 rounded-full transition-colors duration-150 apple-pressable ml-auto sm:ml-0 cursor-pointer"
        >
          <RefreshCw className="w-3 h-3 text-amber-600" />
          <span>Recalculate</span>
        </button>
      </div>

      {/* Grid containing Health Score Dial and Calculated CFO matrices */}
      <div className="p-5 sm:p-6 grid grid-cols-1 md:grid-cols-12 gap-6">
        
        {/* Row 1: Health indicators & Burn metrics */}
        <div className="md:col-span-5 flex flex-col justify-center items-center p-4 bg-blue-50/20 border border-blue-50/80 rounded-2xl text-center">
          <p className="text-[10px] font-bold text-blue-800 uppercase tracking-widest mb-3">Financial Health Score</p>
          
          <div className="relative flex items-center justify-center mb-3">
            {/* Simple Dynamic score outline ring */}
            <svg className="w-24 h-24 transform -rotate-90">
              <circle
                cx="48"
                cy="48"
                r="40"
                className="text-slate-100"
                strokeWidth="7"
                stroke="currentColor"
                fill="transparent"
              />
              <circle
                cx="48"
                cy="48"
                r="40"
                className="text-blue-500 transition-[stroke-dashoffset] duration-700 ease-[cubic-bezier(0.23,1,0.32,1)]"
                strokeWidth="7"
                strokeDasharray={251.2}
                strokeDashoffset={251.2 - (251.2 * financials.healthScore) / 100}
                strokeLinecap="round"
                stroke="currentColor"
                fill="transparent"
              />
            </svg>
            <div className="absolute flex flex-col items-center">
              <span className="text-3xl font-black text-slate-900 tracking-tight tabular-nums-metric">{financials.healthScore}</span>
              <span className="text-[9px] uppercase tracking-wider text-slate-400 font-bold">out of 100</span>
            </div>
          </div>

          <div className={`px-3 py-1 rounded-full text-xs font-bold border ${statusStyle.color} shadow-sm uppercase tracking-wide text-[10px]`}>
            {statusStyle.label}
          </div>
        </div>

        {/* Row 2: Live calculated financial metrics */}
        <div className="md:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
          
          <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100 flex flex-col justify-between">
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Net Profit Outflow</p>
            <div className="my-2">
              <span className={`text-2xl font-black tracking-tight tabular-nums-metric ${financials.netBalance >= 0 ? "text-amber-600" : "text-rose-600"}`}>
                ₹{financials.netBalance.toLocaleString()}
              </span>
              <p className="text-[10px] font-medium text-slate-500 mt-1">Net Balance (Collections - Operating Outflows)</p>
            </div>
          </div>

          <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100 flex flex-col justify-between">
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Estimated Monthly Outflows</p>
            <div className="my-2">
              <span className="text-2xl font-black text-slate-800 tracking-tight tabular-nums-metric">
                ₹{financials.burnRate.toLocaleString()}
              </span>
              <p className="text-[10px] font-medium text-slate-500 mt-1">Average burn rate for salaries, marketing, and rent</p>
            </div>
          </div>

          <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100 flex flex-col justify-between">
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Active Batch Overdues</p>
            <div className="my-2">
              <span className="text-2xl font-black text-rose-600 tracking-tight tabular-nums-metric">
                ₹{financials.overdueAmount.toLocaleString()}
              </span>
              <p className="text-[10px] font-medium text-slate-500 mt-0.5">{financials.overdueCount} student invoices outstanding</p>
            </div>
          </div>

          <div className="p-4 bg-blue-500/5 rounded-2xl border border-blue-100/55 flex flex-col justify-between">
            <p className="text-[10px] font-bold text-blue-800 uppercase tracking-wider">Profit Margin Ratio</p>
            <div className="my-2">
              <span className="text-2xl font-black text-blue-700 tracking-tight tabular-nums-metric">
                {financials.totalIncome > 0 ? Math.round((financials.netBalance / financials.totalIncome) * 100) : 0}%
              </span>
              <p className="text-[10px] font-medium text-slate-500 mt-0.5">Ratio of retained income from total collected</p>
            </div>
          </div>

        </div>
      </div>

      {/* Error Display inside box layout */}
      {errorStatus && (
        <div className="mx-6 mb-4 p-3.5 bg-rose-50 border border-rose-150 rounded-2xl text-rose-800 text-xs flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">AI CFO Sync Offline</p>
            <p className="opacity-90">{errorStatus}</p>
          </div>
        </div>
      )}

      {/* Interactive AI CFO Recommendations Section */}
      <div className="px-5 sm:px-6 pb-6 pt-2 bg-blue-50/10 border-t border-slate-50">
        <AnimatePresence mode="wait">
          {!auditResult ? (
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 py-2">
              <div className="flex items-center gap-2.5">
                <Sparkles className="w-4 h-4 text-amber-600 animate-pulse mt-0.5" />
                <p className="text-xs text-slate-600 font-medium">Generate an instant, expert financial recommendation plan tailored to live balances.</p>
              </div>
              <button
                onClick={triggerAiAudit}
                disabled={auditLoading}
                className="w-full sm:w-auto flex items-center justify-center gap-2 bg-amber-600 hover:bg-blue-700 disabled:opacity-75 text-white text-xs font-bold py-2.5 px-4.5 rounded-xl shadow-md shadow-blue-605/10 transition-colors duration-150 apple-pressable cursor-pointer"
              >
                {auditLoading ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Analyzing Cashflows...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5 text-blue-100" />
                    <span>Generate AI CFO Audit</span>
                  </>
                )}
              </button>
            </div>
          ) : (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={APPLE_SPRING_UI}
              className="space-y-4"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-blue-800">
                  <Sparkles className="w-4 h-4 text-amber-600 animate-[pulse_2s_infinite]" />
                  <span className="text-xs font-bold uppercase tracking-wider">AI Executive Financial Recommendations</span>
                </div>
                <button
                  onClick={triggerAiAudit}
                  disabled={auditLoading}
                  className="text-[11px] font-bold text-blue-700 hover:text-blue-950 flex items-center gap-1 hover:underline disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw className={`w-3 h-3 ${auditLoading ? "animate-spin" : ""}`} />
                  <span>Re-Audit</span>
                </button>
              </div>

              {/* White card container for crisp typography */}
              <div className="bg-white border border-blue-150 rounded-2xl p-4.5 shadow-sm shadow-blue-950/5">
                <ul className="space-y-3">
                  {renderBullets(auditResult)}
                </ul>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

    </div>
  );
}
