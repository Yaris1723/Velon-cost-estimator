"use client";

import React, { useState } from "react";
import { toast } from "sonner";
import { MIN_PASSWORD_LENGTH, useAuthStore } from "@/store/useAuthStore";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

const FIELDS = [
  { key: "current", label: "Current password", autoComplete: "current-password" },
  { key: "next", label: "New password", autoComplete: "new-password" },
  { key: "repeat", label: "Repeat new password", autoComplete: "new-password" },
] as const;

export default function ChangePasswordForm({ tone = "dark" }: { tone?: "dark" | "light" }) {
  const light = tone === "light";
  const changePassword = useAuthStore((state) => state.changePassword);
  const [values, setValues] = useState({ current: "", next: "", repeat: "" });
  const [isSaving, setIsSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (values.next !== values.repeat) {
      toast.error("The new passwords do not match.");
      return;
    }
    setIsSaving(true);
    const result = await changePassword(values.current, values.next);
    setIsSaving(false);
    if (result.success) {
      toast.success(result.message);
      setValues({ current: "", next: "", repeat: "" });
    } else {
      toast.error(result.message);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3 text-left">
      {FIELDS.map((f) => (
        <div key={f.key} className="space-y-1.5">
          <Label htmlFor={`password-${f.key}`} className={light ? "text-sm font-semibold text-navy" : "text-xs font-semibold text-white/70"}>{f.label}</Label>
          <Input
            id={`password-${f.key}`}
            type="password"
            autoComplete={f.autoComplete}
            minLength={f.key === "current" ? undefined : MIN_PASSWORD_LENGTH}
            required
            className={cn("h-11 rounded-xl px-3", light ? "bg-white border-slate-300 text-navy" : "bg-white/5 border-white/10 text-white")}
            value={values[f.key]}
            onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
          />
        </div>
      ))}
      <Button type="submit" disabled={isSaving} className={cn("w-full font-bold rounded-xl h-11", light ? "bg-navy hover:bg-navy/90 text-white" : "bg-gold hover:bg-gold/90 text-navy")}>
        {isSaving ? "Saving..." : "Change password"}
      </Button>
    </form>
  );
}
