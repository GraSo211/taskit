"use client";

import Aurora from "@/components/reactbits/Aurora/Aurora";

export function HeroAtmosphere() {
  return (
    <div className="hero-atmosphere" aria-hidden="true">
      <Aurora
        colorStops={["#4163ff", "#5cc4a5", "#2743cc"]}
        amplitude={0.7}
        blend={0.55}
        speed={0.28}
        height={0.5}
        scale={1.1}
        glow={0.45}
        brightness={0.65}
        layers={2}
        mouseInteraction={false}
        opacity={0.42}
      />
    </div>
  );
}
