"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/store/useAuthStore";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import AuthScreen from "@/components/AuthScreen";
import { toast } from "sonner";

export default function LoginPage() {
  const login = useAuthStore((state) => state.login);
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    const success = await login(email, password);
    setIsLoading(false);
    if (success) {
      toast.success(`Welcome back, ${useAuthStore.getState().user?.name || "User"}!`);
      router.push("/");
    } else {
      toast.error("Invalid email or password");
    }
  };

  return (
    <AuthScreen title="Cost Estimator" subtitle="Sign in to continue">
      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="space-y-2">
          <Label htmlFor="email" className="text-sm font-semibold text-navy">Email</Label>
          <Input
            id="email"
            type="email"
            autoComplete="username"
            required
            className="h-12 px-4 bg-white border-slate-300 rounded-xl text-navy"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="password" className="text-sm font-semibold text-navy">Password</Label>
          <Input
            id="password"
            type="password"
            autoComplete="current-password"
            required
            className="h-12 px-4 bg-white border-slate-300 rounded-xl text-navy"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        <Button type="submit" disabled={isLoading} className="w-full h-12 bg-navy hover:bg-navy/90 text-white text-base font-semibold rounded-xl">
          {isLoading ? "Signing in..." : "Sign in"}
        </Button>
      </form>
    </AuthScreen>
  );
}
