import MoonReplay from "@/components/intro/MoonReplay";
import AnimatedSky from "./AnimatedSky";

export default function PageBackground({
  children,
  className = "",
  showReplay = false,
}) {
  return (
    <div className={`lab-page ${className}`} data-intro-surface>
      <AnimatedSky />
      {showReplay && <MoonReplay />}
      {children}
    </div>
  );
}
