/* eslint-disable react-hooks/set-state-in-effect */
"use client";

import React, { useState, useEffect, useRef, Suspense, useMemo } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { 
  ArrowLeft, 
  ArrowRight, 
  Save, 
  FileCheck, 
  Calculator, 
  IndianRupee, 
  Download,
  FileSpreadsheet,
  Lock,
  Printer,
  RefreshCw,
  TriangleAlert,
  X,
  HardHat,
  MapPin,
  Calendar as CalendarIcon,
  Plus
} from "lucide-react";
import { useEstimateStore, type ProjectDetails, type MaterialItem, type RateMode } from "@/store/useEstimateStore";
import {
  ADDED_FLOOR_OPTIONS, EXISTING_FLOOR_OPTIONS, EXISTING_FOUNDATIONS, LIBRARY_MATERIALS, NEW_FLOOR_OPTIONS,
  NEW_FOUNDATIONS, PACKAGES, PROJECT_SCOPES, PROJECT_TYPES,
  buildMaterials, computeSummary, floorsLabel, getExpenses, getProfit, getProposalValue, isExtension,
  isLabourMissing, materialKey, packageLabel, projectTypeLabel, type CostInputs,
} from "@/lib/estimate";
import { buildClientQuote, buildInternalReport, exportExcel, fileBase, loadPdfLogo } from "@/lib/exports";
import BrandMark from "@/components/BrandMark";
import NumberInput from "@/components/NumberInput";
import { STATE_NAME } from "@/lib/live-rates";
import OptionSelect from "@/components/OptionSelect";
import RateModeToggle from "@/components/RateModeToggle";
import { format } from "date-fns";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn, formatINR, formatNumber } from "@/lib/utils";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { 
  Table, 
  TableBody, 
  TableCell, 
  TableHead, 
  TableHeader, 
  TableRow 
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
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

/** Changing any of these recalculates the quantities. */
const SIZING_FIELDS: (keyof ProjectDetails)[] = [
  "builtUpArea", "projectType", "projectScope", "existingFloors", "floors", "foundationType", "staircase",
];

const COST_FIELDS: { key: keyof CostInputs; label: string; unit: string; hint: string; extensionOnly?: boolean }[] = [
  { key: "labourRate", label: "Labour rate", unit: "₹ / sq.ft", hint: "Multiplied by the area" },
  { key: "wastage", label: "Wastage", unit: "% of materials", hint: "Extra material lost on site" },
  { key: "transportation", label: "Transport", unit: "₹ total", hint: "Loading and delivery" },
  { key: "existingWork", label: "Existing building work", unit: "₹ total", hint: "Structure test, terrace breaking, column extension", extensionOnly: true },
  { key: "miscellaneous", label: "Miscellaneous", unit: "₹ total", hint: "Permits, water, power, other" },
  { key: "contractorMargin", label: "Profit margin", unit: "% of expenses", hint: "Used only when no sq.ft rate is entered" },
];

function NewEstimateForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const editId = searchParams.get("id");
  const tabParam = searchParams.get("tab");
  const { estimates, addEstimate, updateEstimate, getRate, fetchLiveRates, live, liveStatus, rateCity, rateLibrary, customMaterials } = useEstimateStore();
  const [activeTab, setActiveTab] = useState("details");
  const [isDataLoaded, setIsDataLoaded] = useState(false);
  
  // Custom material dialog states
  const [isAddMaterialOpen, setIsAddMaterialOpen] = useState(false);
  const [selectedLibraryKey, setSelectedLibraryKey] = useState("custom_new");
  const [newMaterialName, setNewMaterialName] = useState("");
  const [newMaterialCategory, setNewMaterialCategory] = useState("Custom");
  const [newMaterialUnit, setNewMaterialUnit] = useState("Nos");
  const [newMaterialQuantity, setNewMaterialQuantity] = useState(1);
  const [newMaterialRate, setNewMaterialRate] = useState(0);

  // Combine standard and custom library materials
  const libraryOptions = useMemo(() => [
    ...LIBRARY_MATERIALS.map(m => ({ ...m, rate: getRate(m.key) })),
    ...customMaterials.map(m => ({
      key: m.key,
      name: m.name,
      category: m.category,
      unit: m.unit,
      rate: rateLibrary[m.key] ?? 0
    }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  ], [rateLibrary, customMaterials, live]);

  const handleLibrarySelect = (key: string) => {
    const selected = libraryOptions.find(o => o.key === key);
    setSelectedLibraryKey(key);
    setNewMaterialName(selected?.name ?? "");
    setNewMaterialCategory(selected?.category ?? "Custom");
    setNewMaterialUnit(selected?.unit ?? "Nos");
    setNewMaterialRate(selected?.rate ?? 0);
  };

  // Ask before a refresh or closed tab throws away typed work.
  const hasUnsavedWork = useRef(false);
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (hasUnsavedWork.current) event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  // Step 1: Project Details
  const [details, setDetails] = useState<ProjectDetails>(() => ({
    projectName: "",
    clientName: "",
    location: "",
    date: format(new Date(), "yyyy-MM-dd"),
    projectType: "residential",
    builtUpArea: 0,
    floors: 1,
    foundationType: "Isolated Footing",
    wallThickness: "9 inch",
    slabThickness: "5 inch",
    rooms: 2,
    bathrooms: 2,
    staircase: true,
    parking: true,
    projectScope: "new",
    existingFloors: 1,
    rateMode: useEstimateStore.getState().rateMode,
  }));

  // Step 2 & 3: Materials & Rates
  const [materials, setMaterials] = useState<MaterialItem[]>([]);
  
  const [costs, setCosts] = useState<CostInputs>(() => ({
    labourRate: useEstimateStore.getState().rateLibrary.labour ?? 0,
    wastage: 0,
    transportation: 0,
    existingWork: 0,
    miscellaneous: 0,
    contractorMargin: 0,
  }));

  const summary = useMemo(() => computeSummary(details, materials, costs), [details, materials, costs]);
  const estimate = { details, materials, summary };
  const extension = isExtension(details);
  const rateMode: RateMode = details.rateMode ?? "manual";
  const labourMissing = isLabourMissing(estimate);
  const profit = getProfit(estimate);
  const liveForCity = live?.city === rateCity ? live : null;

  const liveRateOf = (item: MaterialItem) => {
    const key = materialKey(item);
    return key ? liveForCity?.rates[key] : undefined;
  };

  // Load existing estimate data if editing
  useEffect(() => {
    if (editId && estimates.length > 0 && !isDataLoaded) {
      const existing = estimates.find(e => e.id === editId);
      if (existing) {
        setDetails(existing.details);
        setMaterials(existing.materials);
        const s = existing.summary;
        const area = existing.details.builtUpArea;
        setCosts({
          labourRate: s.labourRate ?? (area > 0 ? s.labourCost / area : 0),
          wastage: s.wastage,
          transportation: s.transportation,
          existingWork: s.existingWork ?? 0,
          miscellaneous: s.miscellaneous,
          contractorMargin: s.contractorMargin,
        });
        setIsDataLoaded(true);
      }
    }
  }, [editId, estimates, isDataLoaded]);

  // Loaded early so the print window opens straight from the click.
  useEffect(() => {
    void loadPdfLogo();
  }, []);

  // Set active tab if tab param is present
  useEffect(() => {
    if (tabParam) {
      setActiveTab(tabParam);
    }
  }, [tabParam]);

  /** Puts the newest live prices into this estimate. */
  const applyLiveRates = () => {
    const { live: latest, rateCity: city } = useEstimateStore.getState();
    if (latest?.city !== city) return false;
    setMaterials(prev => prev.map(item => {
      const rate = latest.rates[materialKey(item) ?? ""]?.rate;
      return rate === undefined ? item : { ...item, rate, total: item.quantity * rate };
    }));
    setDetails(prev => ({ ...prev, rateMode: "auto", ratesAppliedAt: latest.fetchedAt, ratesRegion: latest.region ?? latest.city }));
    return true;
  };

  // A new estimate on Auto follows live prices as they arrive. A saved one keeps
  // the prices it was quoted with until the user asks for the latest.
  useEffect(() => {
    if (!editId && rateMode === "auto") applyLiveRates();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live?.fetchedAt]);

  const handleGetLatest = async () => {
    const fetched = await fetchLiveRates();
    const applied = applyLiveRates();
    if (fetched) toast.success("Latest prices added to this estimate.");
    else if (applied) toast.warning("Could not reach the price site. Using the last live prices received.");
    else toast.error("Live prices are not available right now. Prices were not changed.");
  };

  const handleRateModeChange = async (mode: RateMode) => {
    if (mode === "manual") {
      setDetails(prev => ({ ...prev, rateMode: "manual" }));
      return;
    }
    await handleGetLatest();
  };

  const updateDetails = (patch: Partial<ProjectDetails>) => {
    const next = { ...details, ...patch };
    hasUnsavedWork.current = true;
    setDetails(next);

    // Recalculate only when the user changes a sizing input, so reopening a
    // saved estimate keeps its edited quantities.
    const sizingChanged = SIZING_FIELDS.some(field => field in patch && patch[field] !== details[field]);
    if (sizingChanged) {
      setMaterials(buildMaterials(next, key => getRate(key, next.rateMode), materials));
    }
  };

  const handleDetailChange = (field: keyof ProjectDetails, value: string | number | boolean) => {
    const isNumber = field === "builtUpArea" || field === "sqFtRate";
    updateDetails({ [field]: isNumber ? Math.max(0, Number(value) || 0) : value });
  };

  const handleScopeChange = (scope: string) => updateDetails({
    projectScope: scope as ProjectDetails["projectScope"],
    floors: 1,
    foundationType: scope === "extension" ? EXISTING_FOUNDATIONS[0] : NEW_FOUNDATIONS[0],
  });

  const handlePackageChange = (packageType: string) => {
    const rate = PACKAGES.find(p => p.value === packageType)?.rate;
    updateDetails(rate ? { packageType, sqFtRate: rate } : { packageType });
  };

  const handleMaterialChange = (id: string, field: 'quantity' | 'rate' | 'category' | 'name' | 'brand', value: string | number) => {
    let sanitizedValue = value;
    if (field === 'quantity' || field === 'rate') {
      if (value === "") {
        sanitizedValue = 0;
      } else {
        sanitizedValue = Math.max(0, Number(value));
      }
    }
    hasUnsavedWork.current = true;
    setMaterials(prev => prev.map(item => {
      if (item.id === id) {
        const updated = { ...item, [field]: sanitizedValue };
        if (field === 'quantity' || field === 'rate') {
          updated.total = updated.quantity * updated.rate;
        }
        return updated;
      }
      return item;
    }));
  };

  const handleCostChange = (field: keyof CostInputs, value: number) => {
    hasUnsavedWork.current = true;
    setCosts(prev => ({ ...prev, [field]: value }));
  };

  const handleRemoveMaterial = (id: string) => {
    hasUnsavedWork.current = true;
    setMaterials(prev => prev.filter(item => item.id !== id));
  };

  const handleAddMaterialConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMaterialName.trim()) {
      toast.error("Please enter a material name");
      return;
    }
    const newItem: MaterialItem = {
      id: crypto.randomUUID(),
      name: newMaterialName,
      category: newMaterialCategory,
      unit: newMaterialUnit,
      quantity: newMaterialQuantity || 1,
      rate: newMaterialRate || 0,
      total: (newMaterialQuantity || 1) * (newMaterialRate || 0)
    };
    hasUnsavedWork.current = true;
    setMaterials([...materials, newItem]);
    setIsAddMaterialOpen(false);
    toast.success(`${newMaterialName} added successfully!`);
    
    // Reset state
    setSelectedLibraryKey("custom_new");
    setNewMaterialName("");
    setNewMaterialCategory("Custom");
    setNewMaterialUnit("Nos");
    setNewMaterialQuantity(1);
    setNewMaterialRate(0);
  };

  const handleSave = () => {
    if (!details.projectName.trim() || details.builtUpArea <= 0) {
      toast.error("Enter the project name and area before saving.");
      setActiveTab("details");
      return;
    }
    if (editId) {
      updateEstimate(editId, {
        details,
        materials,
        summary,
      });
      toast.success("Estimate updated successfully!");
    } else {
      const newEstimate = {
        id: crypto.randomUUID(),
        details,
        materials,
        summary,
        version: 1,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      addEstimate(newEstimate);
      toast.success("Estimate saved successfully!");
    }
    hasUnsavedWork.current = false;
    router.push("/");
  };

  const downloadPDF = async (kind: "client" | "internal") => {
    const logo = await loadPdfLogo();
    const doc = kind === "client" ? buildClientQuote(estimate, logo) : buildInternalReport(estimate, logo);
    doc.save(`${fileBase(estimate)}_${kind === "client" ? "Estimate" : "Internal_Report"}.pdf`);
    toast.success("PDF downloaded");
  };

  const printClientQuote = async () => {
    const doc = buildClientQuote(estimate, await loadPdfLogo());
    doc.autoPrint();
    if (!window.open(String(doc.output("bloburl")), "_blank")) {
      toast.error("Allow pop-ups for this site to print.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" onClick={() => router.back()} className="rounded-full">
            <ArrowLeft className="w-5 h-5" />
          </Button>
          <div>
            <h1 className="text-2xl font-bold text-navy">{editId ? "Edit Estimate" : "Create New Estimate"}</h1>
            <p className="text-sm text-muted-foreground">Follow the steps to generate a professional BOQ.</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <Button variant="outline" className="rounded-xl border-slate-200" onClick={handleSave}>
            <Save className="w-4 h-4 mr-2" /> Save Draft
          </Button>
          <Button className="bg-navy hover:bg-navy/90 text-white rounded-xl shadow-lg shadow-navy/10" onClick={handleSave}>
            <FileCheck className="w-4 h-4 mr-2" /> Finalize Estimate
          </Button>
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList variant="custom" className="grid grid-cols-4 w-full h-16 bg-white p-1 rounded-2xl shadow-sm premium-shadow border border-slate-100">
          <TabsTrigger value="details" className="group rounded-xl data-[state=active]:bg-navy data-[state=active]:text-white transition-all text-xs md:text-sm">
            <div className="flex items-center justify-center gap-2 w-full h-full">
              <span className="w-5 h-5 rounded-full border border-current flex items-center justify-center text-[10px] font-bold shrink-0 leading-none">1</span>
              <span className="hidden sm:group-data-[active]:inline lg:inline font-medium">Project Details</span>
            </div>
          </TabsTrigger>
          <TabsTrigger value="quantities" className="group rounded-xl data-[state=active]:bg-navy data-[state=active]:text-white transition-all text-xs md:text-sm">
            <div className="flex items-center justify-center gap-2 w-full h-full">
              <span className="w-5 h-5 rounded-full border border-current flex items-center justify-center text-[10px] font-bold shrink-0 leading-none">2</span>
              <span className="hidden sm:group-data-[active]:inline lg:inline font-medium">Quantities</span>
            </div>
          </TabsTrigger>
          <TabsTrigger value="pricing" className="group rounded-xl data-[state=active]:bg-navy data-[state=active]:text-white transition-all text-xs md:text-sm">
            <div className="flex items-center justify-center gap-2 w-full h-full">
              <span className="w-5 h-5 rounded-full border border-current flex items-center justify-center text-[10px] font-bold shrink-0 leading-none">3</span>
              <span className="hidden sm:group-data-[active]:inline lg:inline font-medium">Rates & Pricing</span>
            </div>
          </TabsTrigger>
          <TabsTrigger value="boq" className="group rounded-xl data-[state=active]:bg-navy data-[state=active]:text-white transition-all text-xs md:text-sm">
            <div className="flex items-center justify-center gap-2 w-full h-full">
              <span className="w-5 h-5 rounded-full border border-current flex items-center justify-center text-[10px] font-bold shrink-0 leading-none">4</span>
              <span className="hidden sm:group-data-[active]:inline lg:inline font-medium">BOQ Summary</span>
            </div>
          </TabsTrigger>
        </TabsList>

        <div className="mt-8">
          <TabsContent value="details" className="animate-in fade-in slide-in-from-bottom-4 duration-500">
            <Card className="border-none shadow-sm premium-shadow">
              <CardHeader className="border-b border-slate-50 px-8 py-6">
                <CardTitle className="text-navy flex items-center gap-2">
                  <HardHat className="w-5 h-5 text-gold" />
                  Basic Project Information
                </CardTitle>
                <CardDescription>Enter the core details of the construction project.</CardDescription>
              </CardHeader>
              <CardContent className="p-5 sm:p-8">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                  <div className="space-y-2">
                    <Label className="text-xs font-bold uppercase tracking-wider text-slate-500">Project Name</Label>
                    <Input 
                      placeholder="E.g. Emerald Heights Residency" 
                      className="h-12 border-slate-200 focus:border-gold rounded-xl transition-all"
                      value={details.projectName}
                      onChange={(e) => handleDetailChange('projectName', e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-xs font-bold uppercase tracking-wider text-slate-500">Client Name</Label>
                    <Input 
                      placeholder="Name of the client" 
                      className="h-12 border-slate-200 focus:border-gold rounded-xl"
                      value={details.clientName}
                      onChange={(e) => handleDetailChange('clientName', e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-xs font-bold uppercase tracking-wider text-slate-500">Site Location</Label>
                    <div className="relative">
                      <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                      <Input 
                        placeholder="District / City" 
                        className="h-12 pl-10 border-slate-200 focus:border-gold rounded-xl"
                        value={details.location}
                        onChange={(e) => handleDetailChange('location', e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label className="text-xs font-bold uppercase tracking-wider text-slate-500">Date</Label>
                    <div className="relative">
                      <CalendarIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                      <Input 
                        type="date" 
                        className="h-12 pl-10 border-slate-200 focus:border-gold rounded-xl"
                        value={details.date}
                        onChange={(e) => handleDetailChange('date', e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label className="text-xs font-bold uppercase tracking-wider text-slate-500">Project Type</Label>
                    <OptionSelect label="Project Type" value={details.projectType} options={PROJECT_TYPES} onChange={(v) => handleDetailChange('projectType', v)} />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-xs font-bold uppercase tracking-wider text-slate-500">Package</Label>
                    <OptionSelect label="Package" value={details.packageType ?? ""} options={[{ value: "", label: "Choose a package" }, ...PACKAGES]} onChange={handlePackageChange} />
                    <p className="text-xs text-slate-500">{PACKAGES.find(p => p.value === details.packageType)?.range ?? "Fills the sq.ft rate for you"}</p>
                  </div>
                </div>

                <div className="mt-12 h-px bg-slate-100" />

                <div className="mt-12">
                   <h3 className="text-lg font-bold text-navy mb-6 flex items-center gap-2">
                    <Calculator className="w-5 h-5 text-gold" />
                    Measurement & Structural Inputs
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
                    {details.projectType !== "interior" && (
                      <div className="space-y-2 md:col-span-2">
                        <Label className="text-xs font-bold uppercase tracking-wider text-slate-500">Construction On</Label>
                        <OptionSelect label="Construction On" value={details.projectScope ?? "new"} options={PROJECT_SCOPES} onChange={handleScopeChange} />
                      </div>
                    )}
                    <div className="space-y-2">
                      <Label className="text-xs font-bold uppercase tracking-wider text-slate-500">{extension ? "New Floors Area (sq.ft)" : "Built-up Area (sq.ft)"}</Label>
                      <NumberInput
                        placeholder="0"
                        className="h-12 border-slate-200 font-bold text-lg rounded-xl text-navy"
                        value={details.builtUpArea}
                        onValueChange={(v) => handleDetailChange('builtUpArea', v)}
                      />
                      <p className="text-xs text-slate-500">{extension ? "Only the floors to be built, all added together" : "All floors added together"}</p>
                    </div>
                    <div className="space-y-2">
                      <Label className="text-xs font-bold uppercase tracking-wider text-slate-500">Sq.Ft Rate (₹/sq.ft)</Label>
                      <div className="relative">
                        <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-sm">₹</span>
                        <NumberInput
                          placeholder="Rate per sq.ft"
                          className="h-12 pl-8 border-slate-200 font-bold text-lg rounded-xl text-navy"
                          value={details.sqFtRate ?? 0}
                          onValueChange={(v) => handleDetailChange('sqFtRate', v)}
                        />
                      </div>
                    </div>
                    {details.projectType !== "interior" && (
                      <>
                        {extension && (
                          <div className="space-y-2">
                            <Label className="text-xs font-bold uppercase tracking-wider text-slate-500">Already Built</Label>
                            <OptionSelect label="Already Built" value={String(details.existingFloors ?? 1)} options={EXISTING_FLOOR_OPTIONS} onChange={(v) => handleDetailChange('existingFloors', Number(v))} />
                          </div>
                        )}
                        <div className="space-y-2">
                          <Label className="text-xs font-bold uppercase tracking-wider text-slate-500">{extension ? "Floors To Add" : "Floors"}</Label>
                          <OptionSelect label="Floors" value={String(details.floors || 1)} options={extension ? ADDED_FLOOR_OPTIONS : NEW_FLOOR_OPTIONS} onChange={(v) => handleDetailChange('floors', Number(v))} />
                          {extension && <p className="text-xs text-slate-500">{floorsLabel(details)}</p>}
                        </div>
                        <div className="space-y-2">
                          <Label className="text-xs font-bold uppercase tracking-wider text-slate-500">Foundation</Label>
                          <OptionSelect
                            label="Foundation"
                            value={details.foundationType}
                            options={(extension ? EXISTING_FOUNDATIONS : NEW_FOUNDATIONS).map(f => ({ value: f, label: f }))}
                            onChange={(v) => handleDetailChange('foundationType', v)}
                          />
                        </div>
                      </>
                    )}
                    <div className="space-y-2 group">
                      <div className="flex items-center justify-between h-full bg-slate-50 p-4 rounded-xl border border-slate-100">
                        <Label className="text-sm font-medium cursor-pointer">Staircase Included?</Label>
                        <Switch 
                          checked={details.staircase} 
                          onCheckedChange={(v) => handleDetailChange('staircase', v)} 
                        />
                      </div>
                    </div>
                  </div>
                  {extension && details.projectType !== "interior" && (
                    <p className="mt-6 flex gap-2 text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-4">
                      <TriangleAlert className="w-5 h-5 shrink-0" />
                      Before quoting, get a structural engineer to check that the existing foundation, columns and slab can carry the new floors.
                    </p>
                  )}
                  <div className="mt-6 space-y-2">
                    <Label htmlFor="client-notes" className="text-xs font-bold uppercase tracking-wider text-slate-500">Notes for the client</Label>
                    <textarea
                      id="client-notes"
                      rows={4}
                      maxLength={1500}
                      className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-navy focus:outline-none focus:ring-2 focus:ring-navy/30"
                      placeholder="Printed on the client PDF. Leave empty for the standard note."
                      value={details.notes ?? ""}
                      onChange={(e) => handleDetailChange("notes", e.target.value)}
                    />
                  </div>
                </div>
              </CardContent>
              <CardFooter className="bg-slate-50/50 p-8 flex justify-end gap-3 rounded-b-2xl">
                <Button 
                  size="lg" 
                  className="bg-navy text-white px-8 rounded-xl"
                  onClick={() => {
                    if (details.builtUpArea <= 0) {
                      toast.error("Please enter a valid built-up area");
                      return;
                    }
                    setActiveTab("quantities");
                  }}
                >
                  Calculate Quantities <ArrowRight className="ml-2 w-4 h-4" />
                </Button>
              </CardFooter>
            </Card>
          </TabsContent>

          <TabsContent value="quantities" className="animate-in fade-in slide-in-from-bottom-4 duration-500">
            <Card className="border-none shadow-sm premium-shadow">
              <CardHeader className="px-8 py-6 border-b border-slate-50 flex flex-row items-center justify-between">
                <div>
                  <CardTitle className="text-navy">Auto-Calculated Material Quantities</CardTitle>
                  <CardDescription>{projectTypeLabel(details.projectType)}, {formatNumber(details.builtUpArea)} sq.ft, {floorsLabel(details)}. Changing the area, floors or foundation recalculates these.</CardDescription>
                </div>
                <Badge variant="outline" className="text-gold border-gold/30 bg-gold/5 px-4 py-1">
                  Adjustable Fields
                </Badge>
              </CardHeader>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-slate-50/80 hover:bg-slate-50/80">
                        <TableHead className="pl-8 font-bold text-navy h-14">Material Name</TableHead>
                        <TableHead className="font-bold text-navy">Brand / specification</TableHead>
                        <TableHead className="font-bold text-navy">Category</TableHead>
                        <TableHead className="font-bold text-navy">Unit</TableHead>
                        <TableHead className="font-bold text-navy w-40">Estimated Quantity</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {materials.map((item) => (
                        <TableRow key={item.id} className="hover:bg-slate-50/50 transition-colors">
                          <TableCell className="pl-8 py-4">
                             <Input 
                              value={item.name}
                              onChange={(e) => handleMaterialChange(item.id, 'name', e.target.value)}
                              className="bg-transparent border-none p-0 font-medium text-navy focus-visible:ring-0 focus-visible:underline"
                             />
                          </TableCell>
                          <TableCell>
                            <Input
                              aria-label={`${item.name} brand`}
                              placeholder="Add brand"
                              maxLength={120}
                              title={item.brand}
                              value={item.brand ?? ""}
                              onChange={(e) => handleMaterialChange(item.id, 'brand', e.target.value)}
                              className="min-w-64 h-10 border-slate-200 rounded-lg text-sm text-navy"
                            />
                          </TableCell>
                          <TableCell>
                             <Input 
                              value={item.category}
                              onChange={(e) => handleMaterialChange(item.id, 'category', e.target.value)}
                              className="bg-transparent border-none p-0 text-slate-500 text-sm focus-visible:ring-0 focus-visible:underline"
                             />
                          </TableCell>
                          <TableCell><Badge variant="secondary" className="bg-slate-100 text-slate-600 rounded-md font-medium">{item.unit}</Badge></TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <NumberInput
                              className="w-28 h-10 border-slate-200 focus:bg-white rounded-lg font-semibold"
                              value={item.quantity}
                              aria-label={`${item.name} quantity`}
                              onValueChange={(v) => handleMaterialChange(item.id, 'quantity', v)}
                            />
                              {!materialKey(item) && (
                                <Button variant="ghost" size="icon" aria-label={`Remove ${item.name}`} className="text-rose-600 hover:bg-rose-50" onClick={() => handleRemoveMaterial(item.id)}>
                                  <X className="w-4 h-4" />
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                      <TableRow className="bg-emerald-50/30 hover:bg-emerald-50/30">
                        <TableCell colSpan={5} className="py-4 pl-8">
                          <Dialog open={isAddMaterialOpen} onOpenChange={setIsAddMaterialOpen}>
                            <DialogTrigger render={
                              <Button variant="ghost" size="sm" className="text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50">
                                <Plus className="w-4 h-4 mr-2" /> Add Custom Material
                              </Button>
                            } />
                            <DialogContent className="sm:max-w-md bg-slate-900 text-white border border-white/10 p-6 rounded-2xl">
                              <DialogHeader>
                                <DialogTitle className="text-xl font-bold text-white flex items-center gap-2">
                                  <Plus className="w-5 h-5 text-gold" />
                                  Add Custom Material
                                </DialogTitle>
                              </DialogHeader>
                              <form onSubmit={handleAddMaterialConfirm} className="space-y-4 py-4 text-left">
                                <div className="space-y-2">
                                  <Label className="text-xs font-bold uppercase tracking-wider text-white/50">Select from library</Label>
                                  <Select
                                    items={[
                                      { value: "custom_new", label: "Custom (not in list)" },
                                      ...libraryOptions.map(o => ({ value: o.key, label: o.name })),
                                    ]}
                                    value={selectedLibraryKey}
                                    onValueChange={(v) => handleLibrarySelect(v || "custom_new")}
                                  >
                                    <SelectTrigger className="h-11 bg-white/5 border-white/10 rounded-xl text-white">
                                      <SelectValue placeholder="Custom (not in list)" />
                                    </SelectTrigger>
                                    <SelectContent className="bg-slate-800 text-white border-white/10">
                                      <SelectItem value="custom_new">Custom (not in list)</SelectItem>
                                      {libraryOptions.map(option => (
                                        <SelectItem key={option.key} value={option.key} className="capitalize">
                                          {option.name} (₹{option.rate}/{option.unit})
                                        </SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                </div>

                                <div className="space-y-2">
                                  <Label htmlFor="mat-name" className="text-xs font-bold uppercase tracking-wider text-white/50">Material Name</Label>
                                  <Input
                                    id="mat-name"
                                    className="h-11 bg-white/5 border-white/10 rounded-xl text-white px-3"
                                    value={newMaterialName}
                                    onChange={(e) => setNewMaterialName(e.target.value)}
                                    disabled={selectedLibraryKey !== "custom_new"}
                                    required
                                  />
                                </div>

                                <div className="grid grid-cols-2 gap-4">
                                  <div className="space-y-2">
                                    <Label htmlFor="mat-cat" className="text-xs font-bold uppercase tracking-wider text-white/50">Category</Label>
                                    <Input
                                      id="mat-cat"
                                      className="h-11 bg-white/5 border-white/10 rounded-xl text-white px-3"
                                      value={newMaterialCategory}
                                      onChange={(e) => setNewMaterialCategory(e.target.value)}
                                      disabled={selectedLibraryKey !== "custom_new"}
                                    />
                                  </div>
                                  <div className="space-y-2">
                                    <Label htmlFor="mat-unit" className="text-xs font-bold uppercase tracking-wider text-white/50">Unit</Label>
                                    <Input
                                      id="mat-unit"
                                      className="h-11 bg-white/5 border-white/10 rounded-xl text-white px-3"
                                      value={newMaterialUnit}
                                      onChange={(e) => setNewMaterialUnit(e.target.value)}
                                      disabled={selectedLibraryKey !== "custom_new"}
                                    />
                                  </div>
                                </div>

                                <div className="grid grid-cols-2 gap-4">
                                  <div className="space-y-2">
                                    <Label htmlFor="mat-qty" className="text-xs font-bold uppercase tracking-wider text-white/50">Quantity</Label>
                                    <NumberInput
                                      id="mat-qty"
                                      min="0.01"
                                      className="h-11 bg-white/5 border-white/10 rounded-xl text-white px-3"
                                      value={newMaterialQuantity}
                                      onValueChange={setNewMaterialQuantity}
                                      required
                                    />
                                  </div>
                                  <div className="space-y-2">
                                    <Label htmlFor="mat-rate" className="text-xs font-bold uppercase tracking-wider text-white/50">Rate (₹)</Label>
                                    <NumberInput
                                      id="mat-rate"
                                      className="h-11 bg-white/5 border-white/10 rounded-xl text-white px-3"
                                      value={newMaterialRate}
                                      onValueChange={setNewMaterialRate}
                                      disabled={selectedLibraryKey !== "custom_new"}
                                      required
                                    />
                                  </div>
                                </div>

                                <DialogFooter className="pt-4 gap-2 flex justify-end bg-transparent border-none">
                                  <DialogClose render={<Button type="button" variant="outline" className="border-white/10 text-white hover:bg-white/5 rounded-xl h-11 px-4" />}>
                                    Cancel
                                  </DialogClose>
                                  <Button type="submit" className="bg-gold hover:bg-gold/90 text-navy font-bold rounded-xl h-11 px-6">
                                    Add Material
                                  </Button>
                                </DialogFooter>
                              </form>
                            </DialogContent>
                          </Dialog>
                        </TableCell>
                      </TableRow>
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
              <CardFooter className="bg-slate-50/50 p-5 sm:p-8 flex flex-wrap gap-3 justify-between rounded-b-2xl">
                <Button variant="outline" size="lg" className="rounded-xl" onClick={() => setActiveTab("details")}>
                  <ArrowLeft className="mr-2 w-4 h-4" /> Back to Details
                </Button>
                <Button size="lg" className="bg-navy text-white px-8 rounded-xl" onClick={() => setActiveTab("pricing")}>
                  Set Rates & Pricing <ArrowRight className="ml-2 w-4 h-4" />
                </Button>
              </CardFooter>
            </Card>
          </TabsContent>

          <TabsContent value="pricing" className="animate-in fade-in slide-in-from-bottom-4 duration-500">
            <Card className="border-none shadow-sm premium-shadow">
              <CardHeader className="px-5 sm:px-8 py-6 border-b border-slate-50 flex flex-wrap items-center justify-between gap-6">
                <div className="max-w-xl">
                  <CardTitle className="text-navy flex items-center gap-2">
                    <IndianRupee className="w-5 h-5 text-gold" />
                    Material Prices
                  </CardTitle>
                  <CardDescription className="mt-1">
                    {rateMode === "auto"
                      ? `Live ${details.ratesRegion ? (details.ratesRegion === STATE_NAME ? `${STATE_NAME} average prices` : `prices for ${details.ratesRegion}`) : "prices"}${details.ratesAppliedAt ? `, added ${format(new Date(details.ratesAppliedAt), "d MMM yyyy, h:mm a")}` : ""}. Locked prices are live; you can type the others.`
                      : "Type your own price for each material."}
                  </CardDescription>
                  <div className="flex flex-wrap items-center gap-3 mt-4">
                    <RateModeToggle mode={rateMode} onChange={handleRateModeChange} />
                    {rateMode === "auto" && (
                      <Button variant="outline" className="h-11 rounded-xl" onClick={handleGetLatest} disabled={liveStatus === "loading"}>
                        <RefreshCw className={cn("w-4 h-4 mr-2", liveStatus === "loading" && "animate-spin")} /> Get latest prices
                      </Button>
                    )}
                  </div>
                </div>
                <div className="sm:text-right">
                  <p className="text-xs text-muted-foreground font-semibold mb-1">Total material cost</p>
                  <p className="text-2xl font-black text-navy">{formatINR(summary.materialTotal)}</p>
                </div>
              </CardHeader>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-slate-50/80 hover:bg-slate-50/80">
                        <TableHead className="pl-8 font-bold text-navy h-14">Material</TableHead>
                        <TableHead className="hidden sm:table-cell font-bold text-navy">Category</TableHead>
                        <TableHead className="font-bold text-navy text-right">Qty / Unit</TableHead>
                        <TableHead className="font-bold text-navy">Rate (₹)</TableHead>
                        <TableHead className="text-right pr-8 font-bold text-navy">Amount (₹)</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {materials.map((item) => (
                        <TableRow key={item.id} className="hover:bg-slate-50/50 transition-colors">
                          <TableCell className="pl-8 font-medium text-navy">{item.name}</TableCell>
                          <TableCell className="hidden sm:table-cell text-slate-500 text-sm italic">{item.category}</TableCell>
                          <TableCell className="text-right text-navy font-medium">{item.quantity} <span className="text-[10px] text-slate-400 font-normal">{item.unit}</span></TableCell>
                          <TableCell>
                            {rateMode === "auto" && liveRateOf(item) ? (
                              <div>
                                <span className="inline-flex items-center gap-1.5 font-bold text-navy">
                                  ₹{formatNumber(item.rate, 2)} <Lock aria-label="Live price" className="w-3 h-3 text-emerald-600" />
                                </span>
                                {liveRateOf(item)?.rate === item.rate && (
                                  <span className="block text-xs text-slate-500">
                                  {liveRateOf(item)?.approx ? "approx. " : ""}₹{formatNumber(liveRateOf(item)!.min, 2)} – {formatNumber(liveRateOf(item)!.max, 2)}
                                </span>
                                )}
                              </div>
                            ) : (
                              <div className="flex items-center gap-2">
                                <span className="text-slate-400 font-medium">₹</span>
                                <NumberInput
                                  aria-label={`${item.name} rate`}
                                  className="w-28 h-10 border-slate-200 rounded-lg font-bold text-navy"
                                  value={item.rate}
                                  onValueChange={(v) => handleMaterialChange(item.id, 'rate', v)}
                                />
                              </div>
                            )}
                          </TableCell>
                          <TableCell className="text-right pr-8 font-bold text-navy">{formatINR(item.quantity * item.rate)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
                <div className="px-5 sm:px-8 py-8 border-t border-slate-100">
                  <h3 className="text-lg font-bold text-navy">Labour and other costs</h3>
                  <p className="text-sm text-slate-500 mt-1 mb-4">These are added to your expenses. The client never sees them.</p>
                  <label className="mb-6 flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 cursor-pointer">
                    <Switch
                      aria-label="Labour will be quoted later"
                      checked={details.labourLater ?? false}
                      onCheckedChange={(v) => handleDetailChange("labourLater", v)}
                    />
                    <span className="text-sm">
                      <span className="block font-semibold text-navy">Labour will be quoted later</span>
                      <span className="text-slate-500">The client PDF will say that labour, transport and lifting are not included.</span>
                    </span>
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                    {COST_FIELDS.filter(f => !f.extensionOnly || extension).map(f => (
                      <div key={f.key} className="space-y-1.5">
                        <Label htmlFor={`cost-${f.key}`} className="text-sm font-semibold text-navy">
                          {f.label} <span className="font-normal text-slate-500">({f.unit})</span>
                        </Label>
                        <NumberInput
                          id={`cost-${f.key}`}
                          placeholder="0"
                          className={cn("h-12 rounded-xl font-bold text-navy", f.key === "labourRate" && labourMissing ? "border-amber-400" : "border-slate-200")}
                          value={costs[f.key]}
                          onValueChange={(v) => handleCostChange(f.key, v)}
                        />
                        <p className="text-xs text-slate-500">
                          {f.key === "labourRate" && costs.labourRate > 0 ? `Labour total ${formatINR(summary.labourCost)}` : f.hint}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </CardContent>
              <CardFooter className="bg-slate-50/50 p-5 sm:p-8 flex flex-wrap gap-3 justify-between rounded-b-2xl">
                <Button variant="outline" size="lg" className="rounded-xl" onClick={() => setActiveTab("quantities")}>
                  <ArrowLeft className="mr-2 w-4 h-4" /> Back to Quantities
                </Button>
                <Button size="lg" className="bg-navy text-white px-8 rounded-xl" onClick={() => setActiveTab("boq")}>
                  View BOQ Summary <ArrowRight className="ml-2 w-4 h-4" />
                </Button>
              </CardFooter>
            </Card>
          </TabsContent>

          <TabsContent value="boq" className="animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              <div className="lg:col-span-2 space-y-6">
                <Card className="border-none shadow-sm premium-shadow p-0 py-0 gap-0">
                  <CardHeader className="bg-navy rounded-t-2xl text-white px-8 py-10 relative overflow-hidden">
                    <div className="absolute right-0 top-0 w-64 h-64 bg-white/5 rounded-full -mr-32 -mt-32" />
                    <div className="relative z-10">
                      <div className="flex items-center gap-3 mb-6">
                        <BrandMark className="w-14 h-14" />
                        <h2 className="text-2xl font-bold tracking-tight">Velon Constructions</h2>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-6">
                        <div>
                          <p className="text-white/40 text-[10px] uppercase font-bold tracking-widest mb-1">Project</p>
                          <p className="text-base font-semibold truncate" title={details.projectName}>{details.projectName || "N/A"}</p>
                        </div>
                        <div>
                          <p className="text-white/40 text-[10px] uppercase font-bold tracking-widest mb-1">Client</p>
                          <p className="text-base font-semibold truncate" title={details.clientName}>{details.clientName || "N/A"}</p>
                        </div>
                        <div>
                          <p className="text-white/40 text-[10px] uppercase font-bold tracking-widest mb-1">Estimate Date</p>
                          <p className="text-base font-semibold">{details.date}</p>
                        </div>
                        <div>
                          <p className="text-white/40 text-[10px] uppercase font-bold tracking-widest mb-1">Project Type</p>
                          <p className="text-base font-semibold">{projectTypeLabel(details.projectType)}{packageLabel(details) && ` (${packageLabel(details)})`}</p>
                        </div>
                        <div>
                          <p className="text-white/40 text-[10px] uppercase font-bold tracking-widest mb-1">Built-up Area</p>
                          <p className="text-base font-semibold">{formatNumber(details.builtUpArea)} sq.ft</p>
                        </div>
                        <div>
                          <p className="text-white/40 text-[10px] uppercase font-bold tracking-widest mb-1">Sq.Ft Rate</p>
                          <p className="text-base font-semibold">{details.sqFtRate ? `${formatINR(details.sqFtRate)}/sq.ft` : "Not set"}</p>
                        </div>
                        <div>
                          <p className="text-white/40 text-[10px] uppercase font-bold tracking-widest mb-1">Floors</p>
                          <p className="text-base font-semibold">
                            {floorsLabel(details)}
                          </p>
                        </div>
                        <div>
                          <p className="text-white/40 text-[10px] uppercase font-bold tracking-widest mb-1">Foundation</p>
                          <p className="text-base font-semibold">{details.projectType === "interior" ? "Not applicable" : details.foundationType}</p>
                        </div>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="p-0 border-x border-slate-50">
                    <div className="overflow-x-auto">
                      <Table>
                        <TableHeader>
                          <TableRow className="bg-slate-50/50 hover:bg-slate-50/50">
                            <TableHead className="pl-8 h-12 text-xs font-bold uppercase tracking-wider text-slate-500">Material / Category</TableHead>
                            <TableHead className="text-xs font-bold uppercase tracking-wider text-slate-500">Unit</TableHead>
                            <TableHead className="text-xs font-bold uppercase tracking-wider text-slate-500">Qty</TableHead>
                            <TableHead className="text-xs font-bold uppercase tracking-wider text-slate-500">Rate</TableHead>
                            <TableHead className="text-right pr-8 text-xs font-bold uppercase tracking-wider text-slate-500">Amount</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {materials.map((m, idx) => (
                             <TableRow key={m.id} className="border-slate-50 hover:bg-slate-50/20 transition-colors">
                              <TableCell className="pl-8 py-3.5">
                                <div className="flex items-center gap-3">
                                  <span className="text-[10px] text-slate-300 font-mono">{String(idx+1).padStart(2, '0')}</span>
                                  <div>
                                    <p className="font-bold text-navy text-sm">{m.name}</p>
                                    <p className="text-[10px] text-slate-400 italic">{m.category}</p>
                                    {m.brand && <p className="text-xs text-slate-600 mt-0.5 whitespace-normal">{m.brand}</p>}
                                  </div>
                                </div>
                              </TableCell>
                              <TableCell className="text-slate-500 text-xs">{m.unit}</TableCell>
                              <TableCell className="text-navy font-semibold text-xs">{formatNumber(m.quantity, 2)}</TableCell>
                              <TableCell className="text-navy text-xs italic">₹{formatNumber(m.rate, 2)}</TableCell>
                              <TableCell className="text-right pr-8 font-bold text-navy">{formatINR(m.quantity * m.rate)}</TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  </CardContent>
                  <div className="p-8 border-t border-slate-50 bg-slate-50/20 flex flex-col gap-3 rounded-b-2xl">
                    {[
                      ["Materials", summary.materialTotal],
                      [`Wastage (${summary.wastage}%)`, (summary.materialTotal * summary.wastage) / 100],
                      ["Labour", summary.labourCost],
                      ["Transport", summary.transportation],
                      ...(extension ? [["Existing building work", summary.existingWork ?? 0]] : []),
                      ["Miscellaneous", summary.miscellaneous],
                    ].map(([label, value]) => (
                      <div key={label} className="flex justify-between items-center gap-4 text-sm">
                        <span className="text-slate-500">{label}</span>
                        <span className="font-semibold text-navy">{formatINR(Number(value))}</span>
                      </div>
                    ))}

                    <div className="h-px bg-slate-200/60 my-2" />

                    <div className="flex justify-between items-center gap-4 text-sm pt-1">
                      <span className="text-slate-500 font-semibold">1. Client price</span>
                      <span className="font-bold text-navy">{formatINR(getProposalValue(estimate))}</span>
                    </div>
                    <div className="flex justify-between items-center gap-4 text-sm">
                      <span className="text-slate-500 font-semibold">2. Total expenses</span>
                      <span className="font-bold text-slate-700">{formatINR(getExpenses(estimate))}</span>
                    </div>

                    <div className="flex justify-between items-center gap-4 pt-4 border-t border-navy/10 mt-2">
                      <span className="text-base font-extrabold text-navy">{labourMissing ? "Balance before labour" : "Projected profit"} (1 - 2)</span>
                      <span className={cn("text-xl font-black tracking-tight", profit < 0 ? "text-rose-600" : labourMissing ? "text-amber-700" : "text-emerald-600")}>
                        {formatINR(profit)}
                      </span>
                    </div>
                    {labourMissing && (
                      <p className="flex gap-2 text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-4">
                        <TriangleAlert className="w-5 h-5 shrink-0" />
                        <span>
                          Labour is not entered, so this is not your real profit.{" "}
                          <button type="button" className="font-bold underline" onClick={() => setActiveTab("pricing")}>Add labour rate</button>
                        </span>
                      </p>
                    )}
                  </div>
                </Card>
              </div>

              <div className="space-y-6">
                <div className="bg-white rounded-2xl premium-shadow p-5 space-y-3">
                  <h3 className="font-bold text-navy">For the client</h3>
                  <p className="text-sm text-slate-500">Shows the price and material quantities. No rates, costs or profit.</p>
                  <Button className="w-full h-12 bg-navy hover:bg-navy/90 text-white rounded-xl" onClick={() => downloadPDF("client")}>
                    <Download className="w-4 h-4 mr-2" /> Download client PDF
                  </Button>
                  <Button variant="outline" className="w-full h-12 rounded-xl" onClick={printClientQuote}>
                    <Printer className="w-4 h-4 mr-2" /> Print client PDF
                  </Button>
                </div>
                <div className="bg-white rounded-2xl premium-shadow p-5 space-y-3">
                  <h3 className="font-bold text-navy">For Velon only</h3>
                  <p className="text-sm text-slate-500">Includes rates, expenses and profit. Do not send to clients.</p>
                  <Button variant="outline" className="w-full h-12 rounded-xl" onClick={() => downloadPDF("internal")}>
                    <Lock className="w-4 h-4 mr-2" /> Internal PDF
                  </Button>
                  <Button variant="outline" className="w-full h-12 rounded-xl" onClick={() => { exportExcel(estimate); toast.success("Excel downloaded"); }}>
                    <FileSpreadsheet className="w-4 h-4 mr-2" /> Internal Excel
                  </Button>
                </div>
              </div>
            </div>
          </TabsContent>
        </div>
      </Tabs>
    </div>
  );
}

/** One form per estimate: switching estimates always starts from clean data. */
function EstimatePage() {
  const editId = useSearchParams().get("id");
  const exists = useEstimateStore((state) => !editId || state.estimates.some((e) => e.id === editId));

  if (!exists) {
    return (
      <div className="py-24 text-center space-y-3">
        <h1 className="text-2xl font-bold text-navy">Estimate not found</h1>
        <p className="text-slate-600">It may have been deleted, or saved in another browser.</p>
        <Link href="/estimates" className="inline-block font-semibold text-navy underline">Go to saved estimates</Link>
      </div>
    );
  }
  return <NewEstimateForm key={editId ?? "new"} />;
}

export default function NewEstimate() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-slate-500 font-semibold">Loading estimate details...</div>}>
      <EstimatePage />
    </Suspense>
  );
}

