export function formatPercent(value: number) {
  return `${Math.round(value * 100)}%`;
}

export function formatSigned(value: number) {
  const n = Math.round(value * 100);
  return `${n > 0 ? "+" : ""}${n}`;
}

export function stanceLabel(sentiment: number) {
  if (sentiment >= 0.12) return "Optimistic";
  if (sentiment <= -0.12) return "Pessimistic";
  return "Mixed";
}

export function outlookLabel(
  stance: "bullish" | "bearish" | "neutral",
  enough = true,
) {
  if (!enough) return "too little talk";
  if (stance === "bullish") return "optimistic";
  if (stance === "bearish") return "pessimistic";
  return "mixed";
}

export function callLabel(stance: "buy" | "sell" | "hold" | "avoid") {
  if (stance === "avoid") return "skip";
  return stance;
}

export function kindLabel(kind: string) {
  switch (kind) {
    case "market":
      return "price talk";
    case "rip":
      return "pack opening";
    case "short":
      return "short";
    default:
      return "other";
  }
}

export function youtubeAt(url: string, startSeconds?: number) {
  if (startSeconds == null || !Number.isFinite(startSeconds) || startSeconds < 0) return url;
  const stamp = Math.floor(startSeconds);
  return `${url}${url.includes("?") ? "&" : "?"}t=${stamp}s`;
}

export function formatClock(seconds?: number) {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) return null;
  const total = Math.floor(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const rest = total % 60;
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
  }
  return `${minutes}:${String(rest).padStart(2, "0")}`;
}

export function formatDate(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
  }).format(date);
}

export function formatStamp(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

export function initials(name: string) {
  return name
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}
