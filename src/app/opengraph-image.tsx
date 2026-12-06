import { ImageResponse } from "next/og";

export const alt = "Johanne Jamieson Ventura — Full-Stack Developer";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#080808", color: "#f2f1ed", padding: "48px", fontFamily: "Arial, sans-serif" }}>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 22, textTransform: "uppercase" }}>
        <span>/01</span><span>Full-Stack Developer</span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", fontSize: 112, fontWeight: 900, letterSpacing: -7, lineHeight: 0.82, textTransform: "uppercase" }}>
        <span>Johanne</span><span>Jamieson</span><span>Ventura</span>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 20 }}>
        <span>Metro Manila, Philippines</span><span>Open to opportunities</span>
      </div>
    </div>,
    size,
  );
}
