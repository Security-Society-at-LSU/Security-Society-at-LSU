"use client";
import { useEffect, useState } from "react";

const GLYPHS = "!<>-_\\/[]{}=+*^?#01$%&";

// Renders the real text on the server, then "decodes" it in the browser:
// each letter cycles through glyphs before locking in, left to right. Reduced
// motion shows the real text immediately.
export default function ScrambleText({ text, duration = 1100, delay = 350 }) {
  const [scrambled, setScrambled] = useState(null);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (media.matches) return;

    const letters = [...text];
    let frame;
    let start;
    const stop = () => {
      cancelAnimationFrame(frame);
      media.removeEventListener("change", stop);
      setScrambled(null);
    };
    const step = (now) => {
      start ??= now;
      const t = Math.max(0, now - start - delay) / duration;
      if (t >= 1) return stop();
      const locked = Math.floor(t * letters.length);
      setScrambled(
        letters
          .map((ch, i) =>
            ch === " " || i < locked
              ? ch
              : GLYPHS[Math.floor(Math.random() * GLYPHS.length)],
          )
          .join(""),
      );
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    media.addEventListener("change", stop);
    return () => {
      cancelAnimationFrame(frame);
      media.removeEventListener("change", stop);
    };
  }, [text, duration, delay]);

  return (
    <>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">{scrambled ?? text}</span>
    </>
  );
}
