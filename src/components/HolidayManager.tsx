import { useState, useEffect } from "react";
import { supabase } from "../lib/supabase";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "./ui/card";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./ui/table";
import { Plus, Trash2, Loader2, PartyPopper } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "./ui/dialog";
import { formatDate } from "../lib/utils";

export function HolidayManager() {
  const [holidays, setHolidays] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAdding, setIsAdding] = useState(false);
  const [newDate, setNewDate] = useState("");
  const [newReason, setNewReason] = useState("");
  const [isSyncing, setIsSyncing] = useState(false);

  const fetchHolidays = async () => {
    setLoading(true);
    const { data } = await supabase
      .from('holidays')
      .select('*')
      .order('date', { ascending: false });
    setHolidays(data || []);
    setLoading(false);
  };

  useEffect(() => {
    fetchHolidays();
  }, []);

  const handleAddHoliday = async () => {
    if (!newDate) return;
    setIsSyncing(true);
    try {
      const { error: hError } = await supabase
        .from('holidays')
        .insert([{ date: newDate, reason: newReason }])
        .select()
        .single();

      if (hError) throw hError;

      setNewDate("");
      setNewReason("");
      setIsAdding(false);
      fetchHolidays();
    } catch (err: any) {
      console.error(err);
      alert("Error adding holiday: " + (err.message || "Unknown error"));
    } finally {
      setIsSyncing(false);
    }
  };

  const handleDeleteHoliday = async (id: string, date: string) => {
    if (!confirm("Are you sure? This will instantly remove the holiday status from everyone's calendar.")) return;
    
    const { error } = await supabase.from('holidays').delete().eq('id', id);
    if (error) alert("Error deleting");
    else fetchHolidays();
  };

  return (
    <Card className="rounded-[24px] glass-card">
      <CardHeader className="flex flex-row items-center justify-between pb-3">
        <div className="space-y-1">
          <CardTitle className="text-xs font-semibold uppercase tracking-wider flex items-center gap-2 text-slate-900">
            <PartyPopper className="h-4 w-4 text-[#234B8C]" /> 
            Global Holiday Sync
          </CardTitle>
          <CardDescription className="text-xs text-slate-500">
            Mark institutional holidays to auto-exempt attendance calendars
          </CardDescription>
        </div>
        <Dialog open={isAdding} onOpenChange={setIsAdding}>
          <DialogTrigger asChild>
            <Button 
              size="sm" 
              className="h-8 gap-1.5 text-xs font-semibold rounded-full"
            >
              <Plus className="h-3.5 w-3.5" /> Mark Holiday
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[425px]">
            <DialogHeader>
              <DialogTitle className="text-base font-bold text-slate-900">Mark Global Holiday</DialogTitle>
              <CardDescription className="text-xs text-slate-500">
                This will automatically mark all staff and students as "Holiday" on the selected calendar date.
              </CardDescription>
            </DialogHeader>
            <div className="grid gap-4 py-3">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-800">Holiday Date</label>
                <Input 
                  type="date" 
                  value={newDate} 
                  onChange={(e) => setNewDate(e.target.value)} 
                  className="tabular-nums-metric"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-800">Reason / Name (e.g. Festival Break)</label>
                <Input 
                  placeholder="National Holiday, Festival Break, etc." 
                  value={newReason}
                  onChange={(e) => setNewReason(e.target.value)}
                />
              </div>
            </div>
            <DialogFooter>
              <Button 
                className="w-full font-semibold rounded-full" 
                onClick={handleAddHoliday}
                disabled={isSyncing || !newDate}
              >
                {isSyncing ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Syncing Records...
                  </>
                ) : (
                  "Save Institutional Holiday"
                )}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="flex justify-center p-4">
            <Loader2 className="h-4 w-4 animate-spin text-[#234B8C]" />
          </div>
        ) : holidays.length === 0 ? (
          <p className="text-xs text-center py-4 italic text-slate-500">
            No institutional holidays marked yet.
          </p>
        ) : (
          <div className="max-h-[200px] overflow-y-auto pr-1">
            <Table>
              <TableHeader>
                <TableRow className="border-none">
                  <TableHead className="h-9 text-[10px] uppercase font-semibold text-slate-500">Date</TableHead>
                  <TableHead className="h-9 text-[10px] uppercase font-semibold text-slate-500">Reason</TableHead>
                  <TableHead className="h-9 text-[10px] uppercase font-semibold text-right text-slate-500">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {holidays.map((h) => (
                  <TableRow 
                    key={h.id} 
                    className="transition-colors"
                  >
                    <TableCell className="py-2.5 text-xs font-mono font-medium text-slate-800 tabular-nums-metric">{formatDate(h.date)}</TableCell>
                    <TableCell className="py-2.5 text-xs font-medium text-slate-800">{h.reason || "General Holiday"}</TableCell>
                    <TableCell className="py-2.5 text-right">
                      <Button 
                        variant="ghost" 
                        size="icon" 
                        className="h-7 w-7 text-slate-400 hover:text-rose-600 hover:bg-rose-500/10 rounded-full transition-colors"
                        onClick={() => handleDeleteHoliday(h.id, h.date)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
