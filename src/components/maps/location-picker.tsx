"use client";
import { useUiText } from "@/lib/i18n/use-ui-text";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LocationMap } from "@/components/maps/location-map";
import { isCoordinates } from "@/lib/locations";
import { cn } from "@/lib/utils";
import type { Coordinates } from "@/types/domain";

export interface LocationPickerProps {
  value?: Coordinates | null;
  onChange: (value: Coordinates | null) => void;
  required?: boolean;
  error?: string;
  className?: string;
}

export function LocationPicker({ value, onChange, required = false, error, className }: LocationPickerProps) {
  const tx = useUiText();
  const valueKey = value ? `${value.latitude},${value.longitude}` : "";
  const [draft, setDraft] = useState<{ key: string; latitude: string; longitude: string } | null>(null);
  const [notice, setNotice] = useState("");
  const [locating, setLocating] = useState(false);

  const latitude = draft && draft.key === valueKey ? draft.latitude : value ? String(value.latitude) : "";
  const longitude = draft && draft.key === valueKey ? draft.longitude : value ? String(value.longitude) : "";

  function choose(point: Coordinates | null) {
    setDraft(null);
    setNotice("");
    onChange(point);
  }
  function apply() {
    const point = { latitude: Number(latitude), longitude: Number(longitude) };
    if (!latitude.trim() || !longitude.trim() || !isCoordinates(point)) { setNotice("Enter both coordinates: latitude -90 to 90, longitude -180 to 180."); return; }
    choose(point);
  }
  function locate() {
    if (!window.isSecureContext || !navigator.geolocation) { setNotice("Device location needs HTTPS or localhost. You can click the map or enter coordinates instead."); return; }
    setLocating(true); setNotice("");
    navigator.geolocation.getCurrentPosition((position) => {
      choose({ latitude: Number(position.coords.latitude.toFixed(6)), longitude: Number(position.coords.longitude.toFixed(6)) });
      setNotice(`Device accuracy: approximately ${Math.round(position.coords.accuracy)} metres. Adjust the pin to the actual handover point, then save.`); setLocating(false);
    }, () => { setNotice("Device location unavailable or permission denied. Click the map or enter coordinates."); setLocating(false); }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 });
  }
  return <section
    className={cn("grid min-w-0 gap-3", error && "rounded-xl border border-danger/60 bg-danger/5 p-3", className)}
    aria-label={tx("Location pin editor")}
    data-testid="location-picker"
  >
    <div>
      <h3 className="font-bold">{tx(required ? "Location pin (required)" : "Location pin (optional)")}</h3>
      <p className="mt-1 text-sm text-muted-600">{tx(required ? "Click the map or enter latitude/longitude to mark your exact handover location. Saving will set this as your primary map pin." : "মানচিত্রে ক্লিক করুন বা pin টেনে সঠিক handover point বেছে নিন। Save করলে ঠিকানার সাথে সংরক্ষিত হবে।")}</p>
    </div>
    <LocationMap points={value ? [{ id: "address", coordinates: value, label: "Selected handover point" }] : []} onChoose={choose} label={tx("Choose handover location")} />
    <div className="grid gap-3 sm:grid-cols-2"><Input label={tx("Latitude")} inputMode="decimal" aria-invalid={error ? true : undefined} value={latitude} onChange={(event) => setDraft({ key: valueKey, latitude: event.target.value, longitude })} hint={tx("After typing, click Apply coordinates.")} placeholder="23.7806" /><Input label={tx("Longitude")} inputMode="decimal" aria-invalid={error ? true : undefined} value={longitude} onChange={(event) => setDraft({ key: valueKey, latitude, longitude: event.target.value })} placeholder="90.4074" /></div>
    <div className="flex flex-wrap gap-2"><Button type="button" size="sm" variant="outline" onClick={apply}>{tx("Apply coordinates")}</Button><Button type="button" size="sm" variant="outline" disabled={locating} onClick={locate}>{locating ? tx("Locating…") : tx("Use device location")}</Button><Button type="button" size="sm" variant="ghost" onClick={() => choose(null)}>{tx("Clear pin")}</Button></div>
    <p className="text-xs text-muted-600">{value ? tx("Selected pin: {0}, {1}", value.latitude, value.longitude) : tx(required ? "No map pin selected yet. Please click the map or enter coordinates to continue." : "No pin selected. This address will be usable as text but will not appear on the map.")}</p>
    {error && <p role="alert" className="text-xs font-medium text-danger">{tx(error)}</p>}
    {notice && <p role="status" className="text-sm text-amber-800">{tx(notice)}</p>}
  </section>;
}
