import { useEffect, useRef } from "react";
import L from "leaflet";
import { READINESS_BUCKETS, buildDirectionsUrls, haversineMiles } from "@/lib/dekalb";
import { supportedDiscount } from "@/lib/supported-discount";

export interface MapPropertyItem {
  id: string;
  parcel_id: string;
  address: string;
  city: string;
  state: string;
  readiness_bucket: string;
  asking_price: number | null;
  back_taxes: number | null;
  assessed_value: number | null;
  price_status?: string | null;
  source_url?: string | null;
  price_source_url?: string | null;
  latitude: number | null;
  longitude: number | null;
}

interface PropertyMapProps {
  properties: MapPropertyItem[];
  userLocation: { lat: number; lng: number } | null;
}

const DEKALB_CENTER: [number, number] = [33.7748, -84.2963];

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export default function PropertyMap({ properties, userLocation }: PropertyMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      center: DEKALB_CENTER,
      zoom: 11,
      scrollWheelZoom: true,
      zoomAnimation: false,
      fadeAnimation: false,
      markerZoomAnimation: false,
    });
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map);
    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.stop();
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerRef.current;
    if (!map || !group) return;
    group.clearLayers();

    const bounds: L.LatLngExpression[] = [];

    if (userLocation) {
      const userMarker = L.circleMarker([userLocation.lat, userLocation.lng], {
        radius: 7,
        color: "#38bdf8",
        fillColor: "#38bdf8",
        fillOpacity: 0.9,
        weight: 2,
      }).bindPopup("<strong>Your current location</strong>");
      userMarker.addTo(group);
      bounds.push([userLocation.lat, userLocation.lng]);
    }

    for (const p of properties) {
      if (p.latitude == null || p.longitude == null) continue;
      const score = supportedDiscount(p);
      const bucketLabel =
        READINESS_BUCKETS.find((b) => b.value === p.readiness_bucket)?.label ?? p.readiness_bucket;
      const dirs = buildDirectionsUrls({
        address: p.address,
        city: p.city,
        state: p.state,
        latitude: p.latitude,
        longitude: p.longitude,
      });
      const distText = userLocation
        ? `<div style="margin-top:4px;font-size:11px;">${haversineMiles(userLocation.lat, userLocation.lng, p.latitude, p.longitude)} mi away</div>`
        : "";

      const isReady = p.readiness_bucket === "ready_now";
      const marker = L.circleMarker([p.latitude, p.longitude], {
        radius: 8,
        color: isReady ? "#eab308" : "#a855f7",
        fillColor: isReady ? "#eab308" : "#a855f7",
        fillOpacity: 0.85,
        weight: 2,
      }).bindPopup(
        `<div style="min-width:190px;font-family:sans-serif;line-height:1.4;">
          <div style="font-weight:600;font-size:13px;">${escapeHtml(p.address)}</div>
          <div style="font-size:11px;color:#555;">Parcel ${escapeHtml(p.parcel_id)} &bull; ${escapeHtml(bucketLabel)}</div>
          ${score ? `<div style="margin-top:4px;font-size:12px;"><strong>Discount:</strong> ${escapeHtml(score.label)}</div>` : ""}
          ${distText}
          <div style="margin-top:6px;display:flex;gap:8px;font-size:11px;">
            <a href="${dirs.google}" target="_blank" rel="noreferrer">Google Maps</a>
            <a href="${dirs.apple}" target="_blank" rel="noreferrer">Apple Maps</a>
          </div>
        </div>`,
      );
      marker.addTo(group);
      bounds.push([p.latitude, p.longitude]);
    }

    if (bounds.length > 0) {
      map.fitBounds(L.latLngBounds(bounds), { padding: [32, 32], maxZoom: 14 });
    }
  }, [properties, userLocation]);

  return (
    <div
      ref={containerRef}
      className="h-[340px] w-full overflow-hidden rounded-xl border border-border"
      aria-label="DeKalb County properties map"
    />
  );
}
