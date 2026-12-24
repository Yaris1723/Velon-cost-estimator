import Image from "next/image";
import mark from "@/assets/velon-mark.png";
import { cn } from "@/lib/utils";

/** Logo symbol on a white tile, so its navy half stays visible on navy. */
export default function BrandMark({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center justify-center shrink-0 w-11 h-11 p-1 bg-white rounded-xl", className)}>
      <Image src={mark} alt="" sizes="64px" className="w-full h-full object-contain" />
    </span>
  );
}
