import { useEffect, useRef, useState } from "react";
import type { ItemShort } from "../types/wfm";
import { getItemAssetPaths } from "../lib/filters";
import { loadItemImageUrl } from "../lib/imageCache";

export type ItemImageSize = "sm" | "md" | "lg";

interface ItemImageProps {
  item?: ItemShort | null;
  alt?: string;
  size?: ItemImageSize;
  lazy?: boolean;
  className?: string;
}

const SIZE_EXPR: Record<ItemImageSize, string> = {
  sm: "calc(var(--ui-thumb-size) * 0.78)",
  md: "var(--ui-thumb-size)",
  lg: "calc(var(--ui-thumb-size) * 1.18)",
};

export function ItemImage({
  item,
  alt = "",
  size = "md",
  lazy = true,
  className = "",
}: ItemImageProps) {
  const { subIcon, thumb, icon } = getItemAssetPaths(item);
  const containerRef = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(!lazy);
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!lazy || inView) return;
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setInView(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { rootMargin: "120px" },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [lazy, inView]);

  useEffect(() => {
    let active = true;
    setSrc(null);
    setFailed(false);

    if (!inView || (!subIcon && !thumb && !icon)) {
      return () => {
        active = false;
      };
    }

    loadItemImageUrl(thumb, icon, subIcon).then((url) => {
      if (!active) return;
      if (url) {
        setSrc(url);
      } else {
        setFailed(true);
      }
    });

    return () => {
      active = false;
    };
  }, [inView, subIcon, thumb, icon]);

  const dim = SIZE_EXPR[size];

  return (
    <div
      ref={containerRef}
      style={{ width: dim, height: dim, borderRadius: "var(--ui-radius)" }}
      className={`flex shrink-0 items-center justify-center overflow-hidden bg-transparent ${className}`}
    >
      {src ? (
        <img
          src={src}
          alt={alt}
          onError={() => {
            setSrc(null);
            setFailed(true);
          }}
          className="h-full w-full object-contain p-0.5"
        />
      ) : (
        <span className="text-xs font-medium text-muted">
          {failed || (!subIcon && !thumb && !icon) ? "—" : ""}
        </span>
      )}
    </div>
  );
}
