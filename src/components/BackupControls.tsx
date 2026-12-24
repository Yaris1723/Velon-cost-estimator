"use client";

import React, { useRef } from "react";
import { Download, Upload } from "lucide-react";
import { toast } from "sonner";
import { useEstimateStore, type BackupData } from "@/store/useEstimateStore";
import { Button } from "@/components/ui/button";

function isBackup(data: unknown): data is BackupData {
  const d = data as BackupData | null;
  return (
    !!d &&
    Array.isArray(d.estimates) &&
    d.estimates.every((e) => e?.id && e.details && e.summary && Array.isArray(e.materials) && e.createdAt && e.updatedAt) &&
    Array.isArray(d.customMaterials) &&
    !!d.rateLibrary && Object.values(d.rateLibrary).every((r) => typeof r === "number")
  );
}

export default function BackupControls() {
  const fileInput = useRef<HTMLInputElement>(null);
  const restoreBackup = useEstimateStore((state) => state.restoreBackup);

  const download = () => {
    const { estimates, customMaterials, rateLibrary } = useEstimateStore.getState();
    const blob = new Blob([JSON.stringify({ estimates, customMaterials, rateLibrary }, null, 2)], { type: "application/json" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `velon-backup-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(link.href);
  };

  const restore = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const data: unknown = JSON.parse(await file.text());
      if (!isBackup(data)) throw new Error("Not a backup");
      toast.success(`Backup loaded: ${restoreBackup(data)} estimate(s) added or updated.`);
    } catch {
      toast.error("This is not a valid Velon backup file.");
    }
  };

  return (
    <div className="pt-4 border-t border-white/10 text-left">
      <h4 className="text-sm font-bold text-white mb-1">Backup</h4>
      <p className="text-xs text-white/60 mb-3">
        Estimates are saved only in this browser. Download a backup often, or load it on another device.
      </p>
      <div className="grid grid-cols-2 gap-2">
        <Button type="button" onClick={download} className="bg-white/10 hover:bg-white/20 text-white rounded-xl h-10 text-xs">
          <Download className="w-4 h-4 mr-1" /> Download backup
        </Button>
        <Button type="button" onClick={() => fileInput.current?.click()} className="bg-white/10 hover:bg-white/20 text-white rounded-xl h-10 text-xs">
          <Upload className="w-4 h-4 mr-1" /> Load backup
        </Button>
      </div>
      <input ref={fileInput} type="file" accept="application/json,.json" className="hidden" aria-label="Backup file" onChange={restore} />
    </div>
  );
}
