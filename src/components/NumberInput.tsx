"use client";

import React, { useState } from "react";
import { Input } from "@/components/ui/input";

type NumberInputProps = Omit<React.ComponentProps<typeof Input>, "value" | "onChange" | "type"> & {
  value: number;
  onValueChange: (value: number) => void;
};

/** Number box that keeps what is being typed ("0.", "0.05") until the box is left. */
export default function NumberInput({ value, onValueChange, onBlur, ...props }: NumberInputProps) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <Input
      type="number"
      min="0"
      step="any"
      {...props}
      value={draft ?? (value === 0 ? "" : value)}
      onChange={(e) => {
        setDraft(e.target.value);
        onValueChange(Math.max(0, Number(e.target.value) || 0));
      }}
      onBlur={(e) => {
        setDraft(null);
        onBlur?.(e);
      }}
    />
  );
}
