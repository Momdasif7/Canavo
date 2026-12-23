"use client";

/**
 * Leaflet map for delivery locations. Client-only — load it through
 * `DeliveryMap` (next/dynamic, ssr: false), never import it directly.
 */
import "leaflet/dist/leaflet.css";
import { useEffect, useMemo, useRef } from "react";
import L from "leaflet";

export interface LatLng {
  lat: number;
  lng: number;
}

export interface MapZone {
  id: string;
  name: string;
  radiusKm: number;
}

export interface LeafletMapProps {
  /** Delivery pin */
  value: LatLng | null;
  /** Outlet position (marker + zone centre) */
  outlet?: LatLng | null;
  /** Delivery zones, drawn as circles of radiusKm around the outlet */
  zones?: MapZone[];
  /** Zone the pin falls in (highlighted) */
  activeZoneId?: string | null;
  /** Click / drag sets the pin; omit for a read-only map */
  onPick?: (p: LatLng) => void;
  /** Bumped when the view should re-centre on `value` (e.g. a search result was chosen) */
  focusKey?: number;
  height?: number;
  className?: string;
}

const INDIA: LatLng = { lat: 20.5937, lng: 78.9629 };

/** Inline SVG pins (Leaflet's default PNG icons don't resolve through the bundler). */
const pinIcon = (color: string, glyph: string) =>
  L.divIcon({
    className: "canavo-pin",
    html: `<svg xmlns="http://www.w3.org/2000/svg" width="30" height="40" viewBox="0 0 30 40" aria-hidden="true"><path d="M15 39s13-13.6 13-24A13 13 0 0 0 2 15c0 10.4 13 24 13 24z" fill="${color}" stroke="#fff" stroke-width="2"/><text x="15" y="20" text-anchor="middle" font-size="13" font-family="system-ui, sans-serif" font-weight="700" fill="#fff">${glyph}</text></svg>`,
    iconSize: [30, 40],
    iconAnchor: [15, 39],
    tooltipAnchor: [0, -34],
  });

const ZONE_COLORS = ["#16a34a", "#0284c7", "#d97706", "#7c3aed", "#db2777"];

/** Tooltip content as a text node (never parsed as HTML). */
const text = (s: string) => document.createTextNode(s) as unknown as HTMLElement;

export default function LeafletMap({ value, outlet, zones = [], activeZoneId, onPick, focusKey, height = 240, className }: LeafletMapProps) {
  const deliveryIcon = useMemo(() => pinIcon("#ef4444", "●"), []);
  const outletIcon = useMemo(() => pinIcon("#c2410c", "C"), []);
  const readOnly = !onPick;

  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const zonesRef = useRef<L.LayerGroup | null>(null);
  const outletRef = useRef<L.Marker | null>(null);
  const pinRef = useRef<L.Marker | null>(null);
  // Latest callback, read by the Leaflet event handlers.
  const onPickRef = useRef(onPick);
  onPickRef.current = onPick;

  // Create the map once (centre / zoom / scroll-wheel are initial options, as before).
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const center = value ?? outlet ?? INDIA;
    const map = L.map(el, {
      center: [center.lat, center.lng],
      zoom: value ? 15 : outlet ? 13 : 5,
      scrollWheelZoom: !readOnly,
      dragging: true,
      attributionControl: true,
    });
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
    }).addTo(map);
    zonesRef.current = L.layerGroup().addTo(map);
    map.on("click", (e: L.LeafletMouseEvent) => onPickRef.current?.({ lat: e.latlng.lat, lng: e.latlng.lng }));
    mapRef.current = map;

    // Fit outlet + pin on first paint when both exist.
    if (value && outlet) map.fitBounds(L.latLngBounds([value.lat, value.lng], [outlet.lat, outlet.lng]).pad(0.35), { maxZoom: 16 });

    // Keep tiles correct when the container resizes (collapsible panel).
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(el);
    const t = window.setTimeout(() => map.invalidateSize(), 150);
    return () => {
      ro.disconnect();
      window.clearTimeout(t);
      map.remove();
      mapRef.current = null;
      zonesRef.current = null;
      outletRef.current = null;
      pinRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Delivery zones, drawn as circles around the outlet (largest first so smaller ones stay clickable on top).
  const zonesKey = zones.map((z) => `${z.id}|${z.name}|${z.radiusKm}`).join(";");
  useEffect(() => {
    const group = zonesRef.current;
    if (!group) return;
    group.clearLayers();
    if (!outlet) return;
    [...zones]
      .sort((a, b) => b.radiusKm - a.radiusKm)
      .forEach((z, i) => {
        const active = z.id === activeZoneId;
        const color = ZONE_COLORS[i % ZONE_COLORS.length];
        const circle = L.circle([outlet.lat, outlet.lng], {
          radius: z.radiusKm * 1000,
          color,
          weight: active ? 3 : 1.5,
          fillOpacity: active ? 0.12 : 0.04,
          dashArray: active ? undefined : "4 6",
        });
        circle.bindTooltip(text(`${z.name} · ${z.radiusKm} km`), { sticky: true });
        // Clicks inside a zone still drop the pin.
        if (!readOnly) circle.on("click", (e: L.LeafletMouseEvent) => onPickRef.current?.({ lat: e.latlng.lat, lng: e.latlng.lng }));
        group.addLayer(circle);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [outlet?.lat, outlet?.lng, zonesKey, activeZoneId, readOnly]);

  // Outlet marker.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (!outlet) {
      outletRef.current?.remove();
      outletRef.current = null;
      return;
    }
    if (outletRef.current) outletRef.current.setLatLng([outlet.lat, outlet.lng]);
    else outletRef.current = L.marker([outlet.lat, outlet.lng], { icon: outletIcon, interactive: true }).bindTooltip(text("Outlet")).addTo(map);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [outlet?.lat, outlet?.lng, outletIcon]);

  // Delivery pin (draggable when editable).
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (!value) {
      pinRef.current?.remove();
      pinRef.current = null;
      return;
    }
    let pin = pinRef.current;
    if (!pin) {
      pin = L.marker([value.lat, value.lng], { icon: deliveryIcon, draggable: !readOnly }).addTo(map);
      pin.on("dragend", (e) => {
        const p = (e.target as L.Marker).getLatLng();
        onPickRef.current?.({ lat: p.lat, lng: p.lng });
      });
      pinRef.current = pin;
    } else {
      pin.setLatLng([value.lat, value.lng]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value?.lat, value?.lng, deliveryIcon]);

  const hasPin = !!value;
  // Pin editability + tooltip follow read-only mode.
  useEffect(() => {
    const pin = pinRef.current;
    if (!pin) return;
    if (pin.dragging) {
      if (readOnly) pin.dragging.disable();
      else pin.dragging.enable();
    }
    pin.unbindTooltip().bindTooltip(text(readOnly ? "Delivery location" : "Drag to the exact spot"));
  }, [readOnly, hasPin]);

  // Re-centre on the pin when explicitly asked (not on first render).
  const firstFocus = useRef(true);
  useEffect(() => {
    if (firstFocus.current) {
      firstFocus.current = false;
      return;
    }
    const map = mapRef.current;
    if (map && value) map.setView([value.lat, value.lng], Math.max(map.getZoom(), 16), { animate: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusKey]);

  return (
    <div className={className} style={{ height }} data-testid="delivery-map">
      <div ref={containerRef} style={{ height: "100%", width: "100%" }} className="canavo-map rounded-xl" />
    </div>
  );
}
