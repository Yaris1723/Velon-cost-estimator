import React from "react";
import Image from "next/image";
import artwork from "@/assets/velon-murugan.webp";
import logo from "@/assets/velon-logo.png";

/**
 * Welcome screen. On computers the artwork is shown whole beside the form; on
 * phones its upper part fades into the page. Nothing is placed over the deity.
 */
export default function AuthScreen({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-[#fbf7ee] lg:flex">
      <div className="relative w-full aspect-[1320/1150] max-h-[55dvh] overflow-hidden lg:w-auto lg:max-h-none lg:h-dvh lg:sticky lg:top-0 lg:aspect-[1320/2312] lg:shrink-0">
        <Image
          src={artwork}
          alt="Lord Murugan with his vel and peacock, above the Velon Constructions logo"
          fill
          preload
          sizes="(min-width: 1024px) 58vh, 100vw"
          className="object-cover object-top lg:object-center"
        />
        <div aria-hidden className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-b from-transparent to-[#fbf7ee] lg:inset-y-0 lg:left-auto lg:right-0 lg:h-auto lg:w-12 lg:bg-gradient-to-r" />
      </div>

      <main className="flex-1 flex items-center justify-center px-6 pb-12 pt-2 lg:py-12">
        <div className="w-full max-w-sm">
          <Image src={logo} alt="Velon Constructions. Dream, Build, Deliver" sizes="144px" className="w-36 h-auto mx-auto mb-8 lg:hidden" />
          <h1 className="text-2xl font-bold tracking-tight text-navy text-center">{title}</h1>
          <p className="mt-2 mb-8 text-sm text-slate-600 text-center">{subtitle}</p>
          {children}
        </div>
      </main>
    </div>
  );
}
