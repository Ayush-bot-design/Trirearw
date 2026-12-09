import { useState, useEffect, useRef, FormEvent } from "react";
import { motion, AnimatePresence } from "motion/react";
import { APPLE_SPRING_DRAWER, APPLE_SPRING_SNAPPY, APPLE_TAP_PRESS } from "../lib/motion";
import { MessageSquare, Sparkles, X, Send, Loader2, RefreshCw, AlertCircle, Coins, HelpCircle } from "lucide-react";
import { api } from "../lib/api";
import { supabase } from "../lib/supabase";

type Role = "user" | "assistant";

interface Message {
  role: Role;
  content: string;
}

export function TreasuryAdvisor() {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([
    {
      role: "assistant",
      content: "Namaste! I am your **Triyuga Treasury Advisor**.\n\nI can analyze operating cash flows, suggest fund allocations, forecast future collections, and identify active batch fee overdues using live academy databases.\n\nAsk me anything, or select a quick question below!",
    },
  ]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [errorStatus, setErrorStatus] = useState<string | null>(null);

  // States to accumulate local database structures for AI context
  const [invoices, setInvoices] = useState<any[]>([]);
  const [expenses, setExpenses] = useState<any[]>([]);
  const [batches, setBatches] = useState<any[]>([]);
  const [students, setStudents] = useState<any[]>([]);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  // Suggested Quick Queries for the user
  const quickPrompts = [
    {
      label: "Overdue Batch",
      query: "Which student batch has the highest outstanding overdue amount right now?",
      icon: <HelpCircle className="w-3.5 h-3.5 text-blue-650" />
    },
    {
      label: "Month Summary",
      query: "Summarize our expenses for this month. Where are we spending the most?",
      icon: <Coins className="w-3.5 h-3.5 text-blue-650" />
    },
    {
      label: "Resource Allocation",
      query: "We collected ₹50,000 this week. What of this should we allocate for next month's salaries and marketing?",
      icon: <Sparkles className="w-3.5 h-3.5 text-blue-650" />
    },
    {
      label: "Next Month Income",
      query: "What is my projected income for next month based on upcoming installments?",
      icon: <MessageSquare className="w-3.5 h-3.5 text-blue-650" />
    }
  ];

  // Refresh context database from active memory/Supabase
  const loadContextData = async () => {
    try {
      const [invs, exps, bts, studs] = await Promise.all([
        api.getInvoices(),
        api.getExpenses(),
        api.getBatches(),
        api.getStudents()
      ]);
      setInvoices(invs || []);
      setExpenses(exps || []);
      setBatches(bts || []);
      setStudents(studs || []);
      setErrorStatus(null);
    } catch (err: any) {
      console.error("Treasury Advisor failed to capture system context:", err);
      setErrorStatus("Could not fetch real-time financial snapshots.");
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadContextData();
    }
  }, [isOpen]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isLoading]);

  const handleSubmit = async (e?: FormEvent, customText?: string) => {
    e?.preventDefault();
    const queryText = (customText || input).trim();
    if (!queryText || isLoading) return;

    if (!customText) {
      setInput("");
    }

    const nextMessages: Message[] = [...messages, { role: "user", content: queryText }];
    setMessages(nextMessages);
    setIsLoading(true);
    setErrorStatus(null);

    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token || '';

      // Post full conversational flow along with live snapshot context
      const response = await fetch("/api/treasury/chat", {
        method: "POST",
        headers: { 
          "Content-Type": "application/json",
          "Authorization": token ? `Bearer ${token}` : ""
        },
        body: JSON.stringify({
          messages: nextMessages,
          context: {
            invoices,
            expenses,
            batches,
            students
          }
        })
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

      const resData = await response.json();

      if (!resData.success) {
        throw new Error(resData.error || resData.details || "API server reported an error.");
      }

      setMessages((prev) => [...prev, { role: "assistant", content: resData.reply }]);
    } catch (error: any) {
      console.error("Advisor submission failure:", error);
      setErrorStatus(
        error.message && error.message.includes("GEMINI_API_KEY") 
          ? "GEMINI_API_KEY is missing. Please declare it in Settings > Secrets."
          : `Consultation failed. Details: ${error.message || "Verify server is online and API Key is active."}`
      );
    } finally {
      setIsLoading(false);
    }
  };

  // Safe micro-markdown parser
  function renderContent(text: string, role: Role) {
    const isUser = role === "user";
    const textClass = isUser ? "text-white" : "text-slate-700";
    const boldClass = isUser ? "font-bold text-white" : "font-bold text-blue-900";

    return text.split('\n').map((line, i) => {
      let clean = line;
      const isBullet = line.trim().startsWith('* ') || line.trim().startsWith('- ');
      if (isBullet) {
        clean = line.replace(/^[\s*-]+/, '').trim();
      }

      // Match bold tags **text**
      const parts = clean.split(/(\*\*.*?\*\*)/g);
      const parsedElements = parts.map((part, idx) => {
        if (part.startsWith('**') && part.endsWith('**')) {
          return <strong key={idx} className={boldClass}>{part.slice(2, -2)}</strong>;
        }
        return part;
      });

      if (isBullet) {
        return (
          <li key={i} className={`ml-5 list-disc pl-1 my-1 ${textClass} font-normal`}>
            {parsedElements}
          </li>
        );
      }

      if (line.trim() === '') {
        return <div key={i} className="h-2" />;
      }

      return (
        <p key={i} className={`my-1 leading-relaxed ${textClass} font-normal`}>
          {parsedElements}
        </p>
      );
    });
  }

  return (
    <>
      {/* Floating Sparkle Trigger Button */}
      <div className="fixed bottom-5 right-5 z-[40]" id="treasury-ai-bubble">
        <motion.button
          whileTap={APPLE_TAP_PRESS}
          onClick={() => setIsOpen(true)}
          className="flex items-center gap-2 bg-amber-600 hover:bg-blue-700 text-white font-semibold p-3.5 sm:px-5 sm:py-3.5 rounded-full shadow-lg shadow-blue-500/20 hover:shadow-blue-500/30 transition-colors duration-150 group border border-blue-400/20 cursor-pointer"
        >
          <div className="relative">
            <Sparkles className="w-5 h-5 text-blue-50" />
            <span className="absolute -top-1.5 -right-1.5 flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-300 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-blue-400"></span>
            </span>
          </div>
          <span className="hidden sm:inline-block text-sm tracking-wide">Treasury Advisor</span>
        </motion.button>
      </div>

      {/* Sliding Side Panel Drawer */}
      <AnimatePresence>
        {isOpen && (
          <>
            {/* Backdrop Overlay */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={APPLE_SPRING_SNAPPY}
              onClick={() => setIsOpen(false)}
              className="fixed inset-0 bg-slate-950/25 backdrop-blur-xs z-50"
            />

            {/* Sliding Container Drawer */}
            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={APPLE_SPRING_DRAWER}
              className="fixed right-0 top-0 bottom-0 w-full sm:w-[500px] bg-white/95 backdrop-blur-2xl border-l border-slate-200/80 h-full flex flex-col z-50 shadow-2xl overflow-hidden font-sans"
              id="treasury_drawer_panel"
            >
              {/* Header section with white/emerald gradient & shadow */}
              <div className="p-4 bg-blue-50/30 border-b border-blue-100/80 flex items-center justify-between shadow-sm">
                <div className="flex items-center gap-2.5">
                  <div className="bg-gradient-to-tr from-blue-500 to-teal-600 p-2 rounded-xl text-white shadow-inner font-bold">
                    <Sparkles className="w-5 h-5 text-blue-50" />
                  </div>
                  <div>
                    <h3 className="font-bold text-blue-950 tracking-wide text-sm sm:text-base">Treasury AI Advisor</h3>
                    <div className="flex items-center gap-1.5">
                      <span className="sm:inline-block h-1.5 w-1.5 rounded-full bg-blue-500 animate-[pulse_1.5s_infinite]" />
                      <p className="text-[11px] text-blue-700 font-semibold uppercase tracking-wider">Triyuga Financial Core Live</p>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={loadContextData}
                    title="Refresh Live Context Databases"
                    className="p-1.5 rounded-lg text-blue-700 hover:text-blue-900 hover:bg-blue-50 transition-colors duration-200 cursor-pointer"
                  >
                    <RefreshCw className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setIsOpen(false)}
                    className="p-1.5 rounded-lg text-blue-700 hover:text-blue-900 hover:bg-blue-50 transition-colors duration-200 cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Scrollable Chat Area */}
              <div 
                ref={scrollContainerRef}
                className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-50"
              >
                {messages.map((msg, index) => (
                  <div
                    key={index}
                    className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm transition-colors shadow-sm ${
                        msg.role === "user"
                          ? "bg-amber-600 text-white rounded-br-none"
                          : "bg-white text-slate-800 border border-blue-100 rounded-bl-none shadow-blue-900/5"
                      }`}
                    >
                      {renderContent(msg.content, msg.role)}
                    </div>
                  </div>
                ))}

                {isLoading && (
                  <div className="flex justify-start">
                    <div className="bg-white border border-blue-100 rounded-2xl rounded-bl-none px-4 py-3 text-slate-800 text-sm flex items-center gap-2 shadow-sm shadow-blue-900/5 animate-pulse">
                      <Loader2 className="w-4 h-4 text-amber-600 animate-spin" />
                      <span className="text-xs text-blue-800 font-semibold">Live core analysis in progress...</span>
                    </div>
                  </div>
                )}

                {/* Error Banner in body */}
                {errorStatus && (
                  <div className="p-3.5 bg-rose-50 border border-rose-150 rounded-xl text-rose-800 text-xs flex items-start gap-2.5">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                    <div>
                      <p className="font-semibold">Context Capture Failure</p>
                      <p className="opacity-90">{errorStatus}</p>
                    </div>
                  </div>
                )}

                <div ref={messagesEndRef} />
              </div>

              {/* Quick access prompts suggestions row */}
              <div className="px-4 py-3 bg-blue-50/10 border-t border-blue-100/80 shadow-sm">
                <p className="text-[10px] font-bold text-blue-800 tracking-wider uppercase mb-2">Ask Advisor Quick Questions</p>
                <div className="flex flex-wrap gap-2">
                  {quickPrompts.map((p, i) => (
                    <button
                      key={i}
                      disabled={isLoading}
                      onClick={() => handleSubmit(undefined, p.query)}
                      className="flex items-center gap-1.5 bg-white hover:bg-blue-50 hover:text-blue-950 border border-blue-100 text-blue-950 text-[11px] font-medium py-1.5 px-3 rounded-full shadow-sm transition-colors duration-150 apple-pressable disabled:opacity-50 disabled:pointer-events-none cursor-pointer"
                    >
                      {p.icon}
                      <span>{p.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Input Form Footer */}
              <form 
                onSubmit={handleSubmit}
                className="p-4 bg-white border-t border-blue-100 flex gap-2 shadow-inner"
              >
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  disabled={isLoading}
                  placeholder="Ask advisor about batch collections, overdues..."
                  className="flex-1 bg-slate-50 border border-blue-100 text-slate-800 placeholder-slate-400 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-amber-600 focus:ring-1 focus:ring-blue-500/20 transition-colors disabled:opacity-60"
                />
                <button
                  type="submit"
                  disabled={!input.trim() || isLoading}
                  className="bg-amber-600 hover:bg-blue-700 disabled:opacity-50 text-white p-2.5 rounded-xl shadow-md transition-colors duration-150 apple-pressable shrink-0 flex items-center justify-center cursor-pointer shadow-amber-600/10 hover:shadow-blue-650/20"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
