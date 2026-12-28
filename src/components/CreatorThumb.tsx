import Image from "next/image";
import { getSnapshot } from "@/lib/data";
import { initials } from "@/lib/format";
import type { Creator } from "@/lib/types";

export function CreatorThumb({
  creator,
  slug,
  name,
  size = 40,
}: {
  creator?: Creator;
  slug?: string;
  name?: string;
  size?: number;
}) {
  const resolvedSlug = creator?.slug ?? slug ?? "";
  const resolvedName = creator?.name ?? name ?? "";
  const src = creator?.thumbnailUrl ?? (resolvedSlug ? getSnapshot().avatars?.[resolvedSlug] : undefined);

  if (src) {
    return (
      <Image
        src={src}
        alt=""
        width={size}
        height={size}
        className="shrink-0 rounded-full border border-line object-cover"
      />
    );
  }

  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-full border border-line bg-white/5 text-xs text-foil"
      style={{ width: size, height: size }}
    >
      {initials(resolvedName || resolvedSlug)}
    </span>
  );
}
