import { ImageResponse } from "next/og";

export const alt = "Taskit — un paso cada día";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "72px 80px",
          background: "#F5F2EC",
          color: "#221E1B",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <svg width="64" height="64" viewBox="0 0 24 24" fill="none">
            <path
              d="M12 3.5v17M3.5 12h17M6 6l12 12M18 6 6 18"
              stroke="#D6343F"
              strokeLinecap="round"
              strokeWidth="1.65"
            />
            <circle cx="12" cy="12" r="3.1" fill="#D6343F" />
          </svg>
          <div style={{ fontSize: 44, fontWeight: 600, display: "flex" }}>Taskit</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
          <div style={{ fontSize: 112, lineHeight: 1.05, display: "flex" }}>
            Un paso cada día.
          </div>
          <div style={{ fontSize: 34, color: "#5C544D", display: "flex" }}>
            Tareas, rutinas y metas en un espacio tranquilo.
          </div>
        </div>
        <div style={{ display: "flex", height: 8, width: 240, background: "#D6343F", borderRadius: 4 }} />
      </div>
    ),
    size,
  );
}
