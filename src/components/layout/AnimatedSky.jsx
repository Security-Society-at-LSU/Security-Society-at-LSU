"use client";

import { useEffect, useRef } from "react";

export default function AnimatedSky() {
  const sky = useRef(null);

  useEffect(() => {
    const layer = sky.current;
    const sync = () => layer.toggleAttribute("data-paused", document.hidden);
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, []);

  return (
    <div ref={sky} className="lab-sky" aria-hidden="true">
      <div className="lab-stars" data-intro-layer="ground" />
      <div className="lab-stars lab-stars--far" data-intro-layer="ground" />
      <div className="lab-horizon" data-intro-layer="moon" />
      <div className="lab-scan" data-intro-layer="ground" />
    </div>
  );
}
