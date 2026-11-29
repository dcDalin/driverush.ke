/**
 * The Leaflet half of `BranchMap`, loaded only in the browser once the map
 * is near the screen. OpenStreetMap's own tiles, credited in the corner as
 * its licence asks. Branch names and addresses are what schools typed, so
 * pins and popups are built from text nodes, never HTML strings.
 *
 * On a touch screen one finger scrolls the page, not the map: the map pans
 * only with the mouse, and zooms with its buttons or a double tap.
 */
import "leaflet/dist/leaflet.css";
import "./branch-map.css";

import L from "leaflet";
import * as React from "react";

import { mapsHref } from "~/lib/school/public-profile";

export type MapBranch = {
  name: string;
  address: string | null;
  pin: { lat: number; lng: number };
};

const TILES = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const CREDIT =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

/** Close enough to read the streets around one branch. */
const ONE_BRANCH_ZOOM = 15;

function pinIcon(name: string) {
  const el = document.createElement("span");
  el.className = "branch-map-pin";
  el.setAttribute("aria-hidden", "true");
  el.title = name;
  return L.divIcon({
    html: el,
    className: "branch-map-pin-box",
    iconSize: [28, 36],
    iconAnchor: [14, 34],
    popupAnchor: [0, -30],
  });
}

function popup(branch: MapBranch) {
  const box = document.createElement("div");
  box.className = "branch-map-popup";
  const name = document.createElement("strong");
  name.textContent = branch.name;
  box.append(name);
  if (branch.address) {
    const address = document.createElement("span");
    address.textContent = branch.address;
    box.append(address);
  }
  const link = document.createElement("a");
  link.href = mapsHref(branch.pin);
  link.target = "_blank";
  link.rel = "noopener";
  link.textContent = "Map and directions";
  box.append(link);
  return box;
}

export default function LeafletBranchMap({
  school,
  branches,
}: {
  school: string;
  branches: MapBranch[];
}) {
  const box = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const el = box.current;
    if (!el) return;
    const map = L.map(el, {
      scrollWheelZoom: false,
      dragging: !L.Browser.mobile,
      // Half steps, so the branches fill the box instead of a small middle.
      zoomSnap: 0.5,
      attributionControl: true,
    });
    map.attributionControl.setPrefix(false);
    L.tileLayer(TILES, { maxZoom: 19, attribution: CREDIT }).addTo(map);

    const points = branches.map((b) => L.latLng(b.pin.lat, b.pin.lng));
    for (const [i, branch] of branches.entries()) {
      L.marker(points[i]!, {
        icon: pinIcon(branch.name),
        title: branch.name,
        alt: branch.name,
        keyboard: true,
      })
        .bindPopup(popup(branch))
        .addTo(map);
    }
    // Frame every branch, and again whenever the box changes size (the page
    // settling, a phone turning) until the visitor moves the map themselves.
    let fitting = false;
    let moved = false;
    const frame = () => {
      fitting = true;
      map.invalidateSize({ animate: false });
      if (points.length === 1) {
        map.setView(points[0]!, ONE_BRANCH_ZOOM, { animate: false });
      } else {
        map.fitBounds(L.latLngBounds(points), {
          padding: [32, 32],
          animate: false,
        });
      }
      fitting = false;
    };
    map.on("movestart zoomstart", () => {
      if (!fitting) moved = true;
    });
    frame();
    const resize = new ResizeObserver(() => {
      if (moved) map.invalidateSize();
      else frame();
    });
    resize.observe(el);

    return () => {
      resize.disconnect();
      map.remove();
    };
  }, [branches]);

  return (
    <div
      ref={box}
      role="region"
      aria-label={`Map of ${school}'s branches`}
      className="branch-map absolute inset-0"
    />
  );
}
