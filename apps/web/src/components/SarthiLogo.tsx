import Image from "next/image";

/**
 * SARTHI wordmark (from the SARTHI icon pack). "dark" = dark text for white/light
 * backgrounds, "white" = white text for dark panels. Set the height with className (e.g. h-9 w-auto).
 */
export default function SarthiLogo({ variant = "dark", className = "h-9 w-auto", priority = false }: {
  variant?: "dark" | "white";
  className?: string;
  priority?: boolean;
}) {
  return (
    <Image
      src={variant === "white" ? "/sarthi-logo-white.png" : "/sarthi-logo-dark.png"}
      alt="SARTHI"
      width={889}
      height={210}
      className={className}
      priority={priority}
    />
  );
}
