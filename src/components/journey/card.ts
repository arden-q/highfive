// Receives only the text visible in the share preview. Never pass a planner object.
export async function achievementCard(text: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  const ctx = canvas.getContext("2d");
  if (!ctx)
    throw Error("Image export is unavailable. Use Share or copy instead.");
  const rows: { line: string; heading: boolean }[] = [];
  text.split("\n").forEach((paragraph, index) => {
    const heading = index === 0;
    ctx.font = heading ? "bold 58px sans-serif" : "38px sans-serif";
    let line = "";
    for (const part of paragraph.split(/(\s+)/)) {
      if (ctx.measureText(line + part).width > 900) {
        if (line) rows.push({ line, heading });
        line = "";
      }
      for (const char of part) {
        if (ctx.measureText(line + char).width > 900) {
          rows.push({ line, heading });
          line = "";
        }
        line += char;
      }
    }
    rows.push({ line, heading });
  });
  canvas.height = Math.max(
    740,
    340 + rows.reduce((h, r) => h + (r.heading ? 78 : 56), 0),
  );
  const gradient = ctx.createLinearGradient(0, 0, 1080, canvas.height);
  gradient.addColorStop(0, "#303236");
  gradient.addColorStop(1, "#17181a");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 1080, canvas.height);
  ctx.fillStyle = "#85c8ff";
  ctx.font = "bold 32px sans-serif";
  ctx.fillText("GOAL ACHIEVED", 85, 117);
  let y = 165;
  for (const { line, heading } of rows) {
    ctx.font = heading ? "bold 58px sans-serif" : "38px sans-serif";
    ctx.fillStyle = heading ? "white" : "#cfe6ff";
    y += heading ? 78 : 56;
    ctx.fillText(line, 85, y);
  }
  ctx.fillStyle = "#85c8ff";
  ctx.font = "bold 44px sans-serif";
  ctx.strokeStyle = "#85c8ff";
  ctx.lineCap = "round";
  ctx.lineWidth = 8;
  for (const x of [90, 108, 126]) {
    ctx.beginPath();
    ctx.moveTo(x, canvas.height - 71);
    ctx.lineTo(x + 13, canvas.height - 100);
    ctx.stroke();
  }
  ctx.fillStyle = "white";
  ctx.fillText("highfive", 158, canvas.height - 70);
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/png"),
  );
  if (!blob) throw Error("Could not create your card.");
  const file = new File([blob], "highfive-achievement.png", {
    type: "image/png",
  });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
    } catch (e) {
      if ((e as Error).name !== "AbortError") throw e;
    }
  } else {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(file);
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
}
