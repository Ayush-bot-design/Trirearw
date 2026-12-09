import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../components/ui/table";
import { Badge } from "../components/ui/badge";
import { Input } from "../components/ui/input";
import { Button } from "../components/ui/button";
import { Search, ArrowUpDown } from "lucide-react";
import { api } from "../lib/api";
import { Transaction } from "../types";
import { PieChart, Pie, Cell, ResponsiveContainer, Legend, Tooltip } from "recharts";
import { useAutoRefresh } from "../hooks/useAutoRefresh";
import { formatDate } from "../lib/utils";
import { LogoLoader } from "../components/ui/LogoLoader";

const expenseData = [
  { name: "Payroll", value: 450000 },
  { name: "Rent & Utilities", value: 120000 },
  { name: "Resources", value: 85000 },
  { name: "Marketing", value: 40000 },
];
const COLORS = ["#16A34A", "#2563EB", "#DC2626", "#D97706", "#7C3AED"];

export function Ledger() {
  const navigate = useNavigate();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 8;

  // Filter & Sort state
  const [searchTerm, setSearchTerm] = useState("");
  const [filterType, setFilterType] = useState<"All" | "Income" | "Expense">("All");
  const [filterMonth, setFilterMonth] = useState("");
  const [filterDate, setFilterDate] = useState("");
  const [sortField, setSortField] = useState<"date" | "amount" | "description" | "category">("date");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");

  const loadTransactions = async () => {
    setLoading(true);
    setError(null);
    try {
      const [txData, expData] = await Promise.all([
        api.getTransactions(),
        api.getExpenses()
      ]);

      const unified: any[] = [];
      
      (txData || []).forEach((tx: any) => {
        unified.push({
          id: tx.id,
          date: tx.date || new Date().toISOString().split("T")[0],
          description: tx.description || `Fee Payment (${tx.payment_method || tx.paymentMethod || 'Online'})`,
          category: tx.category || "Fees",
          amount: Number(tx.amount || 0),
          type: "Income"
        });
      });

      (expData || []).forEach((exp: any) => {
        unified.push({
          id: exp.id,
          date: exp.date || new Date().toISOString().split("T")[0],
          description: exp.description || "General Expense",
          category: exp.category || "Operations",
          amount: Number(exp.amount || 0),
          type: "Expense"
        });
      });

      unified.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

      setTransactions(unified as Transaction[]);
    } catch (err: any) {
      console.error("Ledger Load Error:", err);
      setError(err.message || "Failed to load financial records.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTransactions();
  }, []);

  useAutoRefresh(() => {
    loadTransactions();
  }, ['transactions', 'expenses']);

  const totalIncome = transactions.filter(t => t.type === "Income").reduce((acc, curr) => acc + curr.amount, 0);
  const totalExpense = transactions.filter(t => t.type === "Expense").reduce((acc, curr) => acc + curr.amount, 0);
  const netBalance = totalIncome - totalExpense;

  // Filter and Sort Logic
  const filteredAndSortedTransactions = [...transactions]
    .filter(txn => {
      const matchesSearch = 
        (txn.description?.toLowerCase() || "").includes(searchTerm.toLowerCase()) ||
        (txn.category?.toLowerCase() || "").includes(searchTerm.toLowerCase());
      const matchesType = filterType === "All" || txn.type === filterType;
      const matchesMonth = filterMonth ? (txn.date?.startsWith(filterMonth) ?? false) : true;
      const matchesDate = filterDate ? (txn.date === filterDate) : true;
      return matchesSearch && matchesType && matchesMonth && matchesDate;
    })
    .sort((a, b) => {
      let valA = a[sortField] || "";
      let valB = b[sortField] || "";
      
      if (typeof valA === "string") valA = valA.toLowerCase();
      if (typeof valB === "string") valB = valB.toLowerCase();
      
      if (sortField === "amount") {
        valA = a.amount || 0;
        valB = b.amount || 0;
      }
      
      if (valA < valB) return sortOrder === "asc" ? -1 : 1;
      if (valA > valB) return sortOrder === "asc" ? 1 : -1;
      return 0;
    });

  const totalResults = filteredAndSortedTransactions.length;
  const totalPages = Math.max(1, Math.ceil(totalResults / itemsPerPage));
  const startIndex = (currentPage - 1) * itemsPerPage;
  const paginatedTransactions = filteredAndSortedTransactions.slice(startIndex, startIndex + itemsPerPage);

  // Reset pagination when filter changes
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, filterType, filterMonth, filterDate]);

  if (error) {
    return (
      <div className="space-y-6">
        <h1 className="desktop-page-title">Ledger & Financial Hub</h1>
        <Card className="border-destructive/20 bg-destructive/5">
          <CardContent className="p-12 flex flex-col items-center justify-center text-center space-y-4">
             <Search className="h-12 w-12 text-destructive opacity-80" />
             <div className="space-y-1">
               <p className="text-xl font-bold text-destructive">Financial Data Inaccessible</p>
               <p className="text-sm text-muted-foreground max-w-md mx-auto">{error}</p>
             </div>
             <Button onClick={loadTransactions} variant="outline" className="mt-4 border-destructive/30 text-destructive hover:bg-destructive/10">
               Retry Connection
             </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh]">
        <LogoLoader className="w-16 h-16 text-slate-800" />
        <p className="mt-4 text-sm font-medium text-slate-500 animate-pulse">Loading ledger...</p>
      </div>
    );
  }

  // Group expenses for the chart
  const dynamicExpenseData = transactions
    .filter(t => t.type === "Expense")
    .reduce((acc: any[], curr) => {
      const existing = acc.find(item => item.name === curr.category);
      if (existing) {
        existing.value += curr.amount;
      } else {
        acc.push({ name: curr.category, value: curr.amount });
      }
      return acc;
    }, []);

  const chartDataToUse = dynamicExpenseData.length > 0 ? dynamicExpenseData : expenseData;

  return (
    <div className="space-y-6">
      <h1 className="desktop-page-title">Ledger & Financial Hub</h1>
      
      <div className="grid gap-4 md:grid-cols-3">
        <div>
          <Card className="glass-card border-primary/20">
            <CardContent className="p-6">
              <h3 className="text-sm font-medium tracking-tight text-primary mb-2">Net Balance</h3>
              <div className="text-4xl font-bold text-primary tabular-nums-metric">₹{netBalance.toLocaleString()}</div>
            </CardContent>
          </Card>
        </div>
        <div>
          <Card className="glass-card">
            <CardContent className="p-6">
              <h3 className="text-sm font-medium tracking-tight text-muted-foreground mb-2">Total Revenue</h3>
              <div className="text-3xl font-bold text-success tabular-nums-metric">₹{totalIncome.toLocaleString()}</div>
            </CardContent>
          </Card>
        </div>
        <div>
          <Card 
            className="glass-card glass-card-interactive cursor-pointer group" 
            onClick={() => navigate('/expenses')}
          >
            <CardContent className="p-6">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-sm font-medium tracking-tight text-muted-foreground">Total Expenses</h3>
                <span className="text-xs text-muted-foreground bg-slate-100 px-2 py-0.5 rounded-full flex items-center gap-1 group-hover:bg-slate-200 transition-colors">View <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg></span>
              </div>
              <div className="text-3xl font-bold text-destructive tabular-nums-metric">₹{totalExpense.toLocaleString()}</div>
            </CardContent>
          </Card>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <div className="md:col-span-1">
          <Card>
            <CardHeader>
              <CardTitle>Expense Breakdown</CardTitle>
            </CardHeader>
            <CardContent className="h-[300px] flex items-center justify-center">
               <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={chartDataToUse}
                      cx="50%"
                      cy="50%"
                      innerRadius={60}
                      outerRadius={80}
                      paddingAngle={5}
                      dataKey="value"
                      stroke="none"
                      animationBegin={0}
                      animationDuration={1500}
                    >
                      {chartDataToUse.map((_entry, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip 
                      contentStyle={{ backgroundColor: '#ffffff', border: 'none', borderRadius: '8px', color: '#2d2a26', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                      itemStyle={{ color: '#2d2a26' }}
                      formatter={(value: number) => `₹${value.toLocaleString()}`}
                    />
                    <Legend verticalAlign="bottom" height={36}/>
                  </PieChart>
                </ResponsiveContainer>
            </CardContent>
          </Card>
        </div>

        <div className="md:col-span-2">
          <Card>
            <CardHeader className="flex flex-col sm:flex-row items-center justify-between gap-4">
              <CardTitle>Central Transaction Ledger</CardTitle>
              <div className="flex flex-col sm:flex-row gap-2 w-full sm:flex-wrap sm:justify-end">
                <div className="relative">
                  <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search..."
                    className="pl-8 w-full sm:w-[150px]"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                  />
                </div>
                <select 
                  className="flex h-10 w-full sm:w-[110px] items-center justify-between rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                  value={filterType} 
                  onChange={(e) => setFilterType(e.target.value as any)}
                >
                  <option value="All">All Types</option>
                  <option value="Income">Income</option>
                  <option value="Expense">Expense</option>
                </select>
                <Input 
                  type="month"
                  className="w-full sm:w-[140px]"
                  value={filterMonth}
                  onChange={(e) => {
                    setFilterMonth(e.target.value);
                    if (e.target.value) setFilterDate("");
                  }}
                />
                <Input 
                  type="date"
                  className="w-full sm:w-[140px]"
                  value={filterDate}
                  onChange={(e) => {
                    setFilterDate(e.target.value);
                    if (e.target.value) setFilterMonth("");
                  }}
                />
                {(searchTerm || filterType !== "All" || filterMonth || filterDate) && (
                  <Button variant="ghost" className="px-2" onClick={() => {
                    setSearchTerm("");
                    setFilterType("All");
                    setFilterMonth("");
                    setFilterDate("");
                  }}>
                    Clear
                  </Button>
                )}
              </div>
            </CardHeader>
            <CardContent className="p-0">
               <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>
                      <Button variant="ghost" size="sm" onClick={() => { setSortField("date"); setSortOrder(prev => prev === "desc" ? "asc" : "desc"); }} className="-ml-3">
                        Date <ArrowUpDown className="ml-2 h-4 w-4" />
                      </Button>
                    </TableHead>
                    <TableHead>
                      <Button variant="ghost" size="sm" onClick={() => { setSortField("description"); setSortOrder(prev => prev === "desc" ? "asc" : "desc"); }} className="-ml-3">
                        Description <ArrowUpDown className="ml-2 h-4 w-4" />
                      </Button>
                    </TableHead>
                    <TableHead>
                      <Button variant="ghost" size="sm" onClick={() => { setSortField("category"); setSortOrder(prev => prev === "desc" ? "asc" : "desc"); }} className="-ml-3">
                        Category <ArrowUpDown className="ml-2 h-4 w-4" />
                      </Button>
                    </TableHead>
                    <TableHead className="text-right">
                      <Button variant="ghost" size="sm" onClick={() => { setSortField("amount"); setSortOrder(prev => prev === "desc" ? "asc" : "desc"); }} className="ml-auto -mr-3 flex">
                        Amount <ArrowUpDown className="ml-2 h-4 w-4" />
                      </Button>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {transactions.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center py-8 text-muted-foreground">No transactions recorded.</TableCell>
                    </TableRow>
                  ) : (
                    paginatedTransactions.map((txn) => (
                      <TableRow 
                        key={txn.id}
                        className="group border-b border-slate-100 hover:bg-muted/50 transition-colors"
                      >
                        <TableCell className="text-muted-foreground tabular-nums-metric">{formatDate(txn.date)}</TableCell>
                        <TableCell className="font-medium">{txn.description}</TableCell>
                        <TableCell><Badge variant="outline">{txn.category}</Badge></TableCell>
                        <TableCell className={`text-right font-bold tabular-nums-metric ${txn.type === "Income" ? "text-amber-600" : "text-foreground"}`}>
                          {txn.type === "Income" ? "+" : "-"}₹{txn.amount.toLocaleString()}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
              {totalPages > 1 && (
                <div className="px-6 py-4 bg-slate-50/75 border-t border-slate-100 flex items-center justify-between">
                  <p className="text-xs font-bold text-slate-500 tabular-nums-metric">
                    Page <span className="text-slate-900">{currentPage}</span> of {totalPages}
                  </p>
                  <div className="flex gap-2">
                    <button
                      onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                      disabled={currentPage === 1}
                      className="px-3 py-1 text-xs border rounded-full hover:bg-slate-100 disabled:opacity-50 disabled:cursor-not-allowed apple-pressable transition-[transform,background-color]"
                    >
                      Previous
                    </button>
                    <button
                      onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                      disabled={currentPage === totalPages}
                      className="px-3 py-1 text-xs border rounded-full hover:bg-slate-100 disabled:opacity-50 disabled:cursor-not-allowed apple-pressable transition-[transform,background-color]"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
