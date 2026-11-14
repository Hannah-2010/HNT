"use client";

import { useEffect, useRef, useState } from "react";
import { MapPin } from "lucide-react";
import { TextInput } from "@/components/ui/primitives";

interface Hit {
  display_name: string;
  lat: string;
  lon: string;
}

/** Gợi ý địa chỉ đầy đủ khi đang nhập (OpenStreetMap Nominatim) + gắn định vị Google Maps. */
export function AddressField({
  value,
  mapUrl,
  disabled,
  onChange,
}: {
  value: string;
  mapUrl: string;
  disabled: boolean;
  onChange: (address: string, mapUrl: string) => void;
}) {
  const [hits, setHits] = useState<Hit[]>([]);
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const skip = useRef(false);

  useEffect(() => {
    if (disabled || skip.current || value.trim().length < 4) {
      skip.current = false;
      return;
    }
    clearTimeout(timer.current);
    const ctrl = new AbortController();
    timer.current = setTimeout(async () => {
      try {
        const r = await fetch(
          `https://nominatim.openstreetmap.org/search?format=json&countrycodes=vn&limit=5&accept-language=vi&q=${encodeURIComponent(value)}`,
          { signal: ctrl.signal },
        );
        if (r.ok) {
          setHits((await r.json()) as Hit[]);
          setOpen(true);
        }
      } catch {
        /* bỏ qua: người dùng vẫn nhập tay được */
      }
    }, 450);
    return () => {
      clearTimeout(timer.current);
      ctrl.abort();
    };
  }, [value, disabled]);

  const pick = (h: Hit) => {
    skip.current = true;
    setOpen(false);
    onChange(h.display_name, `https://www.google.com/maps/search/?api=1&query=${h.lat},${h.lon}`);
  };
  const fallbackMap = value ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(value)}` : "";

  return (
    <div className="relative">
      <TextInput
        value={value}
        disabled={disabled}
        placeholder="Nhập số nhà, đường, phường/xã… hệ thống sẽ gợi ý địa chỉ đầy đủ"
        onChange={(e) => onChange(e.target.value, "")}
        onFocus={() => hits.length && setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
      />
      {open && hits.length > 0 && (
        <ul className="absolute z-20 mt-1 max-h-60 w-full overflow-auto rounded-md border border-line-strong bg-bg shadow-lg">
          {hits.map((h) => (
            <li key={`${h.lat},${h.lon},${h.display_name}`}>
              <button
                type="button"
                onMouseDown={() => pick(h)}
                className="flex w-full items-start gap-2 px-3 py-2 text-left text-[13px] hover:bg-subtle"
              >
                <MapPin size={14} className="mt-0.5 shrink-0 text-accent" />
                {h.display_name}
              </button>
            </li>
          ))}
        </ul>
      )}
      {(mapUrl || fallbackMap) && (
        <a
          href={mapUrl || fallbackMap}
          target="_blank"
          rel="noreferrer"
          className="mt-1.5 inline-flex items-center gap-1 text-[12px] text-accent hover:underline"
        >
          <MapPin size={12} /> Xem vị trí trên Google Maps
        </a>
      )}
    </div>
  );
}
