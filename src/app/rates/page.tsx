"use client";

import React, { useState } from "react";
import { TrendingUp, History, Search, Plus, Trash2, RefreshCw, Lock, ExternalLink, TriangleAlert } from "lucide-react";
import { format } from "date-fns";
import { INITIAL_RATES } from "@/lib/constants";
import { LIBRARY_MATERIALS } from "@/lib/estimate";
import { RATE_CITIES } from "@/lib/live-rates";
import { cn, formatNumber } from "@/lib/utils";
import OptionSelect from "@/components/OptionSelect";
import RateModeToggle from "@/components/RateModeToggle";
import { useEstimateStore } from "@/store/useEstimateStore";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { 
  Table, 
  TableBody, 
  TableCell, 
  TableHead, 
  TableHeader, 
  TableRow 
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
  DialogClose,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";

const CITY_OPTIONS = RATE_CITIES.map((city) => ({ value: city, label: city }));

/** Saves on leaving the box, so the history gets one entry and not one per key press. */
function RateInput({ name, rate, onSave }: { name: string; rate: number; onSave: (rate: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <Input
      type="number"
      min="0"
      step="any"
      aria-label={`${name} rate`}
      className="w-32 h-11 border-slate-200 text-right font-bold text-navy rounded-lg focus:border-gold transition-all"
      value={draft ?? (rate === 0 ? "" : rate)}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        if (draft !== null) onSave(Math.max(0, Number(draft) || 0));
        setDraft(null);
      }}
      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
    />
  );
}

export default function MarketRates() {
  const { rateLibrary, updateRateLibrary, customMaterials, addCustomMaterialRate, deleteCustomMaterialRate, rateMode, rateCity, live, liveStatus, rateHistory, setRateMode, setRateCity, fetchLiveRates } = useEstimateStore();
  const [search, setSearch] = useState("");
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newCategory, setNewCategory] = useState("Custom");
  const [newUnit, setNewUnit] = useState("Nos");
  const [newRate, setNewRate] = useState(0);

  const liveForCity = live?.city === rateCity ? live : null;
  const isAuto = rateMode === "auto";

  const displayRates = [
    { key: "labour", name: "Labour", category: "Labour", unit: "Sq.ft", rate: rateLibrary.labour ?? 0, isCustom: false, id: undefined as string | undefined },
    ...LIBRARY_MATERIALS.map(m => ({
      ...m,
      rate: rateLibrary[m.key] ?? INITIAL_RATES[m.key],
      isCustom: false,
      id: undefined as string | undefined
    })),
    ...customMaterials.map(m => ({
      key: m.key,
      name: m.name,
      category: m.category,
      unit: m.unit,
      rate: rateLibrary[m.key] ?? 0,
      isCustom: true,
      id: m.id
    }))
  ];

  const filtered = displayRates.filter(item => 
    item.name.toLowerCase().includes(search.toLowerCase()) ||
    item.category.toLowerCase().includes(search.toLowerCase())
  );

  const handleRefresh = async () => {
    if (await fetchLiveRates()) toast.success(`Latest ${rateCity} prices loaded.`);
    else toast.error("Could not load live prices. Please try again later.");
  };

  const handleAddMaterial = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) {
      toast.error("Please enter a material name");
      return;
    }
    addCustomMaterialRate({
      name: newName,
      category: newCategory,
      unit: newUnit
    }, newRate);
    toast.success(`${newName} added to rates library`);
    setIsAddOpen(false);
    setNewName("");
    setNewCategory("Custom");
    setNewUnit("Nos");
    setNewRate(0);
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-navy">Market Rates</h1>
          <p className="text-muted-foreground mt-1">Prices used when you start a new estimate. Saved estimates do not change.</p>
        </div>
        <div className="flex items-center gap-3">
          <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
            <DialogTrigger render={
              <Button className="bg-gold hover:bg-gold/90 text-navy font-bold rounded-xl h-12 px-6">
                <Plus className="w-4 h-4 mr-2" /> Add Material
              </Button>
            } />
            <DialogContent className="sm:max-w-md bg-slate-900 text-white border border-white/10 p-6 rounded-2xl">
              <DialogHeader>
                <DialogTitle className="text-xl font-bold text-white flex items-center gap-2">
                  <Plus className="w-5 h-5 text-gold" />
                  Add New Rate Item
                </DialogTitle>
              </DialogHeader>
              <form onSubmit={handleAddMaterial} className="space-y-4 py-4 text-left">
                <div className="space-y-2">
                  <Label htmlFor="new-name" className="text-xs font-bold uppercase tracking-wider text-white/50">Material Name</Label>
                  <Input 
                    id="new-name"
                    className="h-11 bg-white/5 border-white/10 rounded-xl text-white px-3"
                    placeholder="E.g. Plywood"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    required
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="new-cat" className="text-xs font-bold uppercase tracking-wider text-white/50">Category</Label>
                    <Input 
                      id="new-cat"
                      className="h-11 bg-white/5 border-white/10 rounded-xl text-white px-3"
                      placeholder="E.g. Woodwork"
                      value={newCategory}
                      onChange={(e) => setNewCategory(e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="new-unit" className="text-xs font-bold uppercase tracking-wider text-white/50">Unit</Label>
                    <Input 
                      id="new-unit"
                      className="h-11 bg-white/5 border-white/10 rounded-xl text-white px-3"
                      placeholder="E.g. Sq.ft"
                      value={newUnit}
                      onChange={(e) => setNewUnit(e.target.value)}
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="new-rate" className="text-xs font-bold uppercase tracking-wider text-white/50">Default Rate (₹)</Label>
                  <Input 
                    id="new-rate"
                    type="number"
                    min="0"
                    step="any"
                    className="h-11 bg-white/5 border-white/10 rounded-xl text-white px-3"
                    value={newRate === 0 ? "" : newRate}
                    onChange={(e) => setNewRate(e.target.value === "" ? 0 : Number(e.target.value))}
                    required
                  />
                </div>
                <DialogFooter className="pt-4 gap-2 flex justify-end bg-transparent border-none">
                  <DialogClose render={<Button type="button" variant="outline" className="border-white/10 text-white hover:bg-white/5 rounded-xl h-11 px-4" />}>
                    Cancel
                  </DialogClose>
                  <Button type="submit" className="bg-gold hover:bg-gold/90 text-navy font-bold rounded-xl h-11 px-6">
                    Add Item
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <Card className="border-none premium-shadow px-5 sm:px-8 py-6">
        <div className="flex flex-wrap items-start gap-6">
          <div className="space-y-2">
            <p className="text-sm font-semibold text-navy">Price mode</p>
            <RateModeToggle mode={rateMode} onChange={setRateMode} />
          </div>
          {isAuto && (
            <>
              <div className="space-y-2 w-full sm:w-48">
                <p className="text-sm font-semibold text-navy">City</p>
                <OptionSelect label="City" value={rateCity} options={CITY_OPTIONS} onChange={setRateCity} />
              </div>
              <Button variant="outline" className="h-12 rounded-xl px-5 sm:mt-7" onClick={handleRefresh} disabled={liveStatus === "loading"}>
                <RefreshCw className={cn("w-4 h-4 mr-2", liveStatus === "loading" && "animate-spin")} />
                {liveStatus === "loading" ? "Loading..." : "Refresh now"}
              </Button>
            </>
          )}
        </div>
        <div className="text-sm text-slate-600" aria-live="polite">
          {!isAuto && "Manual: type your own prices below. They save when you leave the box."}
          {isAuto && liveForCity && (
            <p>
              {liveForCity.region && liveForCity.region !== liveForCity.city && (
                <span className="block mb-1 font-semibold text-navy">
                  The source has no separate list for {liveForCity.city}, so these are {liveForCity.region} average prices.
                </span>
              )}
              Checked {format(new Date(liveForCity.fetchedAt), "d MMM yyyy, h:mm a")}. The source lists these as {liveForCity.sourceUpdated} prices.{" "}
              <a href={liveForCity.sourceUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-navy underline">
                View source <ExternalLink className="w-3.5 h-3.5" />
              </a>
              <span className="block mt-1 text-slate-500">These are market averages. Confirm with your supplier, including GST and delivery, before a final quote.</span>
            </p>
          )}
          {isAuto && liveStatus === "error" && (
            <p className="flex gap-2 mt-2 text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-3">
              <TriangleAlert className="w-5 h-5 shrink-0" />
              {liveForCity
                ? "Could not reach the price site. Showing the last live prices received."
                : `No live prices for ${rateCity} yet. Your manual prices are being used.`}
            </p>
          )}
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <Card className="lg:col-span-2 border-none shadow-sm premium-shadow">
          <CardHeader className="border-b border-slate-50 flex flex-wrap items-center justify-between gap-4 px-5 sm:px-8 py-6">
            <CardTitle className="text-navy flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-gold" />
              Price list
            </CardTitle>
            <div className="relative w-full sm:w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <Input 
                placeholder="Search materials..." 
                className="pl-10 h-10 border-slate-100 bg-slate-50 rounded-lg"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50/50 hover:bg-slate-50/50">
                    <TableHead className="pl-8 h-14 font-bold text-navy text-xs uppercase tracking-wider">Material</TableHead>
                    <TableHead className="hidden sm:table-cell font-bold text-navy text-xs uppercase tracking-wider">Category</TableHead>
                    <TableHead className="font-bold text-navy text-xs uppercase tracking-wider">Unit</TableHead>
                    <TableHead className="font-bold text-navy text-xs uppercase tracking-wider text-right pr-8">Default Rate (₹)</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((item) => (
                    <TableRow key={item.key} className="hover:bg-slate-50/30 transition-colors border-slate-50">
                      <TableCell className="pl-8 py-4 font-medium text-navy">
                        {item.name}
                        {item.isCustom && <Badge className="bg-gold/20 text-gold hover:bg-gold/20 border-none font-bold text-[9px] px-1.5 py-0.5 rounded-md">Custom</Badge>}
                      </TableCell>
                      <TableCell className="hidden sm:table-cell">
                         <span className="text-xs text-slate-400 italic">
                           {item.category}
                         </span>
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary" className="bg-slate-100 text-slate-500 rounded-md text-[10px] uppercase font-bold">{item.unit}</Badge>
                      </TableCell>
                      <TableCell className="text-right pr-8">
                        <div className="flex items-center justify-end gap-3">
                           {isAuto && liveForCity?.rates[item.key] ? (
                             <div>
                               <span className="inline-flex items-center gap-1.5 font-bold text-navy">
                                 ₹{formatNumber(liveForCity.rates[item.key].rate, 2)} <Lock aria-label="Live price" className="w-3 h-3 text-emerald-600" />
                               </span>
                               <span className="block text-xs text-slate-500">
                                 {liveForCity.rates[item.key].approx ? "approx. " : ""}₹{formatNumber(liveForCity.rates[item.key].min, 2)} – {formatNumber(liveForCity.rates[item.key].max, 2)}
                               </span>
                             </div>
                           ) : (
                             <>
                               {isAuto && <span className="text-xs text-slate-500">Manual</span>}
                               <span className="text-slate-400">₹</span>
                               <RateInput name={item.name} rate={item.rate} onSave={(rate) => updateRateLibrary(item.key, rate)} />
                             </>
                           )}
                           {item.isCustom && (
                             <Button 
                               variant="ghost" 
                               size="icon" 
                               className="h-8 w-8 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg shrink-0 ml-1"
                               onClick={() => {
                                 deleteCustomMaterialRate(item.id!);
                                 toast.error(`${item.name} removed from rates`);
                               }}
                             >
                               <Trash2 className="w-4 h-4" />
                             </Button>
                           )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card className="border-none shadow-sm premium-shadow">
            <CardHeader>
              <CardTitle className="text-lg text-navy flex items-center gap-2">
                <History className="w-5 h-5 text-gold" />
                Price changes
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {rateHistory.length === 0 && (
                <p className="text-sm text-slate-500">No price changes yet. Changes you make, and changes in live prices, will show here.</p>
              )}
              {rateHistory.slice(0, 10).map((change) => (
                <div key={change.id} className="flex items-start gap-3 pb-4 border-b border-slate-50 last:border-0 last:pb-0">
                  <div className={cn("w-2 h-2 rounded-full mt-1.5 shrink-0", change.to > change.from ? "bg-rose-500" : "bg-emerald-500")} />
                  <div>
                    <p className="text-sm font-medium text-navy">
                      {change.name}: ₹{formatNumber(change.from, 2)} → ₹{formatNumber(change.to, 2)}
                    </p>
                    <p className="text-xs text-slate-500">{change.source}, {format(new Date(change.at), "d MMM, h:mm a")}</p>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

