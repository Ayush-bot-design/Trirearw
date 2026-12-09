import { useState, useEffect, useMemo } from "react";
import { format, isAfter, isBefore, startOfDay, endOfDay } from "date-fns";
import { api } from "../lib/api";
import { formatDate } from "../lib/utils";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "../components/ui/card";
import { Loader2, Search, Filter, SortAsc, SortDesc, Calendar, Activity, ShieldAlert, ArrowUpDown, ChevronDown, ChevronUp } from "lucide-react";
import { LogoLoader } from "../components/ui/LogoLoader";

type SortField = "created_at" | "action" | "module" | "user";
type SortOrder = "asc" | "desc";

export function AuditLogs() {
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [sortField, setSortField] = useState<SortField>("created_at");
  const [sortOrder, setSortOrder] = useState<SortOrder>("desc");
  const [filterAction, setFilterAction] = useState<string>("ALL");
  const [startDate, setStartDate] = useState<string>("");
  const [endDate, setEndDate] = useState<string>("");

  useEffect(() => {
    const fetchLogs = async () => {
      try {
        const data = await api.getActivityLogs();
        setLogs(data || []);
      } catch (err) {
        console.error("Failed to fetch audit logs:", err);
      } finally {
        setLoading(false);
      }
    };
    fetchLogs();
  }, []);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortOrder(sortOrder === "asc" ? "desc" : "asc");
    } else {
      setSortField(field);
      setSortOrder("desc");
    }
  };

  const actionTypes = useMemo(() => {
    const types = new Set<string>();
    logs.forEach(log => {
      if (log.action) types.add(log.action.toUpperCase());
    });
    return ["ALL", ...Array.from(types).sort()];
  }, [logs]);

  const filteredAndSortedLogs = useMemo(() => {
    let result = [...logs];

    if (filterAction !== "ALL") {
      result = result.filter(log => (log.action || "").toUpperCase() === filterAction);
    }

    if (searchTerm) {
      const lowerQuery = searchTerm.toLowerCase();
      result = result.filter(log => 
        (log.action || "").toLowerCase().includes(lowerQuery) ||
        (log.module || "").toLowerCase().includes(lowerQuery) ||
        (log.user || "").toLowerCase().includes(lowerQuery)
      );
    }
    
    if (startDate) {
      const sDate = startOfDay(new Date(startDate));
      result = result.filter(log => log.created_at && !isBefore(new Date(log.created_at), sDate));
    }
    
    if (endDate) {
      const eDate = endOfDay(new Date(endDate));
      result = result.filter(log => log.created_at && !isAfter(new Date(log.created_at), eDate));
    }

    result.sort((a, b) => {
      let aValue = a[sortField] || "";
      let bValue = b[sortField] || "";

      if (sortField === "created_at") {
        aValue = new Date(a.created_at || 0).getTime();
        bValue = new Date(b.created_at || 0).getTime();
      } else {
        aValue = String(aValue).toLowerCase();
        bValue = String(bValue).toLowerCase();
      }

      if (aValue < bValue) return sortOrder === "asc" ? -1 : 1;
      if (aValue > bValue) return sortOrder === "asc" ? 1 : -1;
      return 0;
    });

    return result;
  }, [logs, searchTerm, sortField, sortOrder, filterAction, startDate, endDate]);

  const getActionColor = (action: string) => {
    const act = (action || "").toUpperCase();
    if (act.includes("DELETE") || act.includes("REMOVE")) return "text-rose-700 bg-rose-50 border-rose-200";
    if (act.includes("CREATE") || act.includes("ADD") || act.includes("REGISTER")) return "text-blue-700 bg-blue-50 border-blue-200";
    if (act.includes("UPDATE") || act.includes("EDIT") || act.includes("MODIFY")) return "text-blue-700 bg-blue-50 border-blue-200";
    if (act.includes("LOGIN") || act.includes("AUTH")) return "text-purple-700 bg-purple-50 border-purple-200";
    return "text-slate-700 bg-slate-100 border-slate-200";
  };

  if (loading) {
    return (
      <div className="flex-1 p-8 flex flex-col items-center justify-center min-h-[60vh]">
        <LogoLoader className="w-16 h-16 text-slate-800" />
        <p className="mt-4 text-sm font-medium text-slate-500 animate-pulse">Loading audit logs...</p>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-12">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="desktop-page-title flex items-center gap-3">
            <Activity className="w-7 h-7 text-amber-600" />
            System Audit Logs
          </h1>
          <p className="text-slate-500 mt-1">Monitor, filter, and track all administrative and user activities across the platform.</p>
        </div>

        <div className="flex items-center gap-2 bg-blue-50 text-blue-800 px-4 py-2 rounded-xl text-sm font-bold border border-blue-100">
          <ShieldAlert className="w-4 h-4" />
          <span>Restricted Admin Access</span>
        </div>
      </div>

      <div>
        <Card className="border-slate-100 shadow-sm overflow-hidden rounded-2xl">
          <CardHeader className="bg-slate-50/50 border-b border-slate-100 py-4 px-6 flex flex-col md:flex-row gap-4 items-start md:items-center justify-between">
            <div className="relative w-full max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search logs by user, action, details..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-4 py-2 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-[border-color,box-shadow] font-medium text-slate-700"
              />
            </div>
            
            <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
              <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-xl px-3 py-1.5 focus-within:ring-2 focus-within:ring-blue-500/20 transition-[border-color,box-shadow] flex-1 md:flex-initial">
                <Calendar className="w-4 h-4 text-slate-400" />
                <input 
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="bg-transparent text-sm font-medium text-slate-700 outline-none flex-1 w-full max-w-[120px]"
                />
                <span className="text-slate-300">-</span>
                <input 
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="bg-transparent text-sm font-medium text-slate-700 outline-none flex-1 w-full max-w-[120px]"
                />
              </div>

              <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-xl px-3 py-1.5 focus-within:ring-2 focus-within:ring-blue-500/20 transition-[border-color,box-shadow]">
                <Filter className="w-4 h-4 text-slate-400" />
                <select
                  value={filterAction}
                  onChange={(e) => setFilterAction(e.target.value)}
                  className="bg-transparent text-sm font-medium text-slate-700 outline-none w-32 cursor-pointer"
                >
                  {actionTypes.map(action => (
                    <option key={action} value={action}>{action}</option>
                  ))}
                </select>
              </div>
              
              {(startDate || endDate) && (
                <button
                  onClick={() => { setStartDate(""); setEndDate(""); }}
                  className="text-xs font-bold text-slate-500 hover:text-rose-600 transition-colors"
                >
                  Clear Info
                </button>
              )}
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 text-slate-500 text-xs uppercase font-bold tracking-wider border-b border-slate-100">
                  <tr>
                    <th className="px-6 py-4 cursor-pointer hover:bg-slate-100/50 transition-colors" onClick={() => handleSort("created_at")}>
                      <div className="flex items-center gap-2">
                        Timestamp
                        {sortField === "created_at" && (sortOrder === "asc" ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />)}
                      </div>
                    </th>
                    <th className="px-6 py-4 cursor-pointer hover:bg-slate-100/50 transition-colors" onClick={() => handleSort("action")}>
                      <div className="flex items-center gap-2">
                        Action Type
                        {sortField === "action" && (sortOrder === "asc" ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />)}
                      </div>
                    </th>
                    <th className="px-6 py-4 cursor-pointer hover:bg-slate-100/50 transition-colors" onClick={() => handleSort("user")}>
                      <div className="flex items-center gap-2">
                        User / Actor
                        {sortField === "user" && (sortOrder === "asc" ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />)}
                      </div>
                    </th>
                    <th className="px-6 py-4 cursor-pointer hover:bg-slate-100/50 transition-colors" onClick={() => handleSort("module")}>
                      <div className="flex items-center gap-2">
                        Target Module
                        {sortField === "module" && (sortOrder === "asc" ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />)}
                      </div>
                    </th>
                    <th className="px-6 py-4">Activity Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100/80">
                  {filteredAndSortedLogs.length > 0 ? (
                    filteredAndSortedLogs.map((log, index) => (
                      <tr 
                        key={log.id || index} 
                        className="hover:bg-slate-50/80 transition-colors group"
                      >
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="flex flex-col">
                            <span className="font-semibold text-slate-800">
                              {log.created_at ? formatDate(log.created_at) : "N/A"}
                            </span>
                            <span className="text-xs text-slate-400 font-medium">
                              {log.created_at ? format(new Date(log.created_at), "h:mm:ss a") : "-"}
                            </span>
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <span className={`px-2.5 py-1 text-[10px] font-black uppercase tracking-widest rounded-md border ${getActionColor(log.action)}`}>
                            {(log.action || "UNKNOWN").split(':')[0]}
                          </span>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap font-medium text-slate-700">
                          {log.user || "System / Guest"}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-slate-500 font-medium">
                          {log.module || "-"}
                        </td>
                        <td className="px-6 py-4 min-w-[300px]">
                          <p className="text-slate-600 font-medium text-xs bg-slate-50 border border-slate-100 rounded-lg px-3 py-2 leading-relaxed">
                            {log.action || "-"}
                          </p>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={5} className="px-6 py-12 text-center text-slate-400">
                        <Activity className="w-8 h-8 mx-auto mb-3 opacity-20" />
                        <p className="font-medium">No audit logs match current filters.</p>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            
            <div className="bg-slate-50 px-6 py-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500 font-medium">
              <span>Showing {filteredAndSortedLogs.length} events</span>
              <span>Sorted by {sortField.replace("_", " ")}</span>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
