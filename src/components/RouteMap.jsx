import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  ChevronDown,
  ChevronUp,
  Globe2,
  Loader2,
  LocateFixed,
  MapPinOff,
} from 'lucide-react';
import { lookupBuiltinCoords, resolveStopCoordinates } from '../utils/geocoding.js';
import { TRAVEL_MODE_MAP } from '../utils/constants.js';
import { buildTravelerProfiles, sameCityName } from '../utils/journey.js';

function escapeHtml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Compute pixel-exact perpendicular offset endpoints so multiple travelers
 * sharing the same leg render as clean parallel subway/metro lines at any zoom.
 */
function offsetSegmentLatLngs(map, latLngA, latLngB, laneIndex, totalLanes, spacingPx = 5.5) {
  if (totalLanes <= 1) return [latLngA, latLngB];

  const p1 = map.latLngToLayerPoint(latLngA);
  const p2 = map.latLngToLayerPoint(latLngB);
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const len = Math.hypot(dx, dy);

  if (len < 1) return [latLngA, latLngB];

  const nx = -dy / len;
  const ny = dx / len;
  const centerShift = (laneIndex - (totalLanes - 1) / 2) * spacingPx;

  const q1 = map.layerPointToLatLng(L.point(p1.x + nx * centerShift, p1.y + ny * centerShift));
  const q2 = map.layerPointToLatLng(L.point(p2.x + nx * centerShift, p2.y + ny * centerShift));
  return [q1, q2];
}

function RouteMap({
  stops = [],
  members = [],
  selectedMemberId = null,
  onSelectMember,
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const layerGroupRef = useRef(null);
  const boundsRef = useRef(null);
  const hasFittedRef = useRef(false);

  const [coordsByPlaceKey, setCoordsByPlaceKey] = useState({});
  const [missingPlaces, setMissingPlaces] = useState([]);
  const [geocoding, setGeocoding] = useState(false);
  const [legendCollapsed, setLegendCollapsed] = useState(false);

  const profiles = useMemo(
    () => buildTravelerProfiles(members, stops),
    [members, stops]
  );

  const uniquePlacesToResolve = useMemo(() => {
    const names = [];
    const seen = new Set();
    const pushName = (raw) => {
      const cleaned = String(raw || '').trim();
      const key = cleaned.toLowerCase();
      if (cleaned && !seen.has(key)) {
        seen.add(key);
        names.push(cleaned);
      }
    };
    stops.forEach((s) => pushName(s.name));
    profiles.forEach((p) => pushName(p.homeCity));
    return names;
  }, [stops, profiles]);

  // Resolve coordinates for stops and member homeCities
  useEffect(() => {
    let cancelled = false;

    async function resolveAll() {
      if (uniquePlacesToResolve.length === 0) {
        setCoordsByPlaceKey({});
        setMissingPlaces([]);
        setGeocoding(false);
        return;
      }

      const immediate = {};
      const needRemote = [];
      uniquePlacesToResolve.forEach((place) => {
        const builtin = lookupBuiltinCoords(place);
        if (builtin) {
          immediate[place.toLowerCase()] = builtin;
        } else {
          needRemote.push(place);
        }
      });

      setCoordsByPlaceKey(immediate);
      if (needRemote.length === 0) {
        setMissingPlaces([]);
        setGeocoding(false);
        return;
      }

      setGeocoding(true);
      const fetched = await Promise.all(
        needRemote.map(async (place) => ({
          place,
          coords: await resolveStopCoordinates(place),
        }))
      );

      if (cancelled) return;

      const merged = { ...immediate };
      const missing = [];
      fetched.forEach(({ place, coords }) => {
        if (coords) {
          merged[place.toLowerCase()] = coords;
        } else {
          missing.push(place);
        }
      });

      setCoordsByPlaceKey(merged);
      setMissingPlaces(missing);
      setGeocoding(false);
    }

    resolveAll();
    return () => {
      cancelled = true;
    };
  }, [uniquePlacesToResolve]);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return undefined;

    const map = L.map(containerRef.current, {
      center: [23.5, 77.5],
      zoom: 5,
      scrollWheelZoom: false,
    });

    const primaryLayer = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
      {
        attribution:
          'Tiles &copy; Esri &mdash; Source: Esri, DeLorme, NAVTEQ, USGS, Intermap, iPC, NRCAN, Esri Japan, METI, Esri China (Hong Kong), Esri (Thailand), TomTom, 2012',
        maxZoom: 19,
      }
    );

    let switchedToFallback = false;
    primaryLayer.on('tileerror', () => {
      if (switchedToFallback) return;
      switchedToFallback = true;
      if (map.hasLayer(primaryLayer)) {
        map.removeLayer(primaryLayer);
      }
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        maxZoom: 19,
      }).addTo(map);
    });

    primaryLayer.addTo(map);

    const layerGroup = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = layerGroup;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
      hasFittedRef.current = false;
    };
  }, []);

  // Draw all multi-traveler paths, parallel offsets, home pins, and stop markers
  const drawMapLayers = useCallback(
    (fitToBounds = false) => {
      const map = mapRef.current;
      const layerGroup = layerGroupRef.current;
      if (!map || !layerGroup) return;

      layerGroup.clearLayers();

      const getCoords = (placeName) => {
        const key = String(placeName || '')
          .trim()
          .toLowerCase();
        return key ? coordsByPlaceKey[key] || null : null;
      };

      const stopCoords = stops.map((s) => getCoords(s.name));
      const allLatLngs = [];

      // Collect leg -> list of traveler profiles sharing that consecutive stop leg
      const legParticipants = stops.map((_, idx) => {
        if (idx >= stops.length - 1) return [];
        return profiles.filter((p) => p.joinIndex <= idx && p.leaveIndex >= idx + 1);
      });

      // 1. Draw dashed INBOUND & OUTBOUND legs per traveler
      profiles.forEach((p) => {
        const homeCoords = getCoords(p.homeCity);
        const joinStop = stops[p.joinIndex];
        const leaveStop = stops[p.leaveIndex];
        const joinCoords = stopCoords[p.joinIndex];
        const leaveCoords = stopCoords[p.leaveIndex];

        const isSpotlit = !selectedMemberId || selectedMemberId === p.memberId;
        const opacity = isSpotlit ? 0.9 : 0.16;
        const weight = selectedMemberId === p.memberId ? 4 : 2.75;

        // Inbound dashed leg: homeCity -> joinStop
        if (
          homeCoords &&
          joinCoords &&
          joinStop &&
          !sameCityName(p.homeCity, joinStop.name)
        ) {
          const inboundModeLabel =
            TRAVEL_MODE_MAP[p.inboundMode]?.label || p.inboundMode;
          const pts = [
            L.latLng(homeCoords.lat, homeCoords.lng),
            L.latLng(joinCoords.lat, joinCoords.lng),
          ];
          allLatLngs.push(...pts);

          L.polyline(pts, {
            color: p.color,
            weight,
            opacity,
            dashArray: '7 7',
          })
            .bindTooltip(
              `[${p.number}] ${escapeHtml(p.name)} · ${escapeHtml(
                p.homeCity
              )} → ${escapeHtml(joinStop.name)} (${escapeHtml(inboundModeLabel)})`,
              { sticky: true }
            )
            .addTo(layerGroup);
        }

        // Outbound dashed leg: leaveStop -> homeCity
        if (
          homeCoords &&
          leaveCoords &&
          leaveStop &&
          !sameCityName(p.homeCity, leaveStop.name)
        ) {
          const outboundModeLabel =
            TRAVEL_MODE_MAP[p.outboundMode]?.label || p.outboundMode;
          const pts = [
            L.latLng(leaveCoords.lat, leaveCoords.lng),
            L.latLng(homeCoords.lat, homeCoords.lng),
          ];
          allLatLngs.push(...pts);

          // Slight offset if inbound & outbound connect the same city pair
          const needsOffset =
            joinStop && sameCityName(joinStop.name, leaveStop.name);
          const finalPts = needsOffset
            ? offsetSegmentLatLngs(map, pts[0], pts[1], 1, 2, 7)
            : pts;

          L.polyline(finalPts, {
            color: p.color,
            weight: weight - 0.25,
            opacity: opacity * 0.8,
            dashArray: '4 8',
          })
            .bindTooltip(
              `[${p.number}] ${escapeHtml(p.name)} return · ${escapeHtml(
                leaveStop.name
              )} → ${escapeHtml(p.homeCity)} (${escapeHtml(outboundModeLabel)})`,
              { sticky: true }
            )
            .addTo(layerGroup);
        }
      });

      // 2. Draw solid SHARED legs with parallel subway-line offsets
      stops.forEach((stop, idx) => {
        if (idx >= stops.length - 1) return;
        const c1 = stopCoords[idx];
        const c2 = stopCoords[idx + 1];
        if (!c1 || !c2) return;

        const nextStop = stops[idx + 1];
        const p1 = L.latLng(c1.lat, c1.lng);
        const p2 = L.latLng(c2.lat, c2.lng);
        allLatLngs.push(p1, p2);

        const travelersOnLeg = legParticipants[idx];
        const modeLabel =
          TRAVEL_MODE_MAP[stop.travelModeToNext || 'car/cab']?.label || 'Car / Cab';

        if (travelersOnLeg.length === 0) {
          // Neutral route guide if no members currently assigned to this leg
          L.polyline([p1, p2], {
            color: '#94a3b8',
            weight: 2.5,
            opacity: 0.55,
            dashArray: '4 4',
          })
            .bindTooltip(
              `${escapeHtml(stop.name)} → ${escapeHtml(nextStop.name)} (${escapeHtml(
                modeLabel
              )})`,
              { sticky: true }
            )
            .addTo(layerGroup);
          return;
        }

        travelersOnLeg.forEach((p, laneIdx) => {
          const isSpotlit = !selectedMemberId || selectedMemberId === p.memberId;
          const offsetPts = offsetSegmentLatLngs(
            map,
            p1,
            p2,
            laneIdx,
            travelersOnLeg.length,
            5.5
          );

          L.polyline(offsetPts, {
            color: p.color,
            weight: selectedMemberId === p.memberId ? 5 : 3.5,
            opacity: isSpotlit ? 0.95 : 0.16,
            lineCap: 'round',
          })
            .bindTooltip(
              `[${p.number}] ${escapeHtml(p.name)} · ${escapeHtml(
                stop.name
              )} → ${escapeHtml(nextStop.name)} (${escapeHtml(modeLabel)})`,
              { sticky: true }
            )
            .addTo(layerGroup);
        });
      });

      // 3. Draw homeCity origin pins for cities that are not already main trip stops
      const stopCityNames = stops.map((s) => s.name);
      const homePinsRendered = new Set();
      profiles.forEach((p) => {
        if (!p.homeCity) return;
        const homeCoords = getCoords(p.homeCity);
        if (!homeCoords) return;
        if (stopCityNames.some((sn) => sameCityName(sn, p.homeCity))) return;

        const key = `${p.homeCity.toLowerCase()}__${p.memberId}`;
        if (homePinsRendered.has(key)) return;
        homePinsRendered.add(key);

        const isSpotlit = !selectedMemberId || selectedMemberId === p.memberId;
        const pt = L.latLng(homeCoords.lat, homeCoords.lng);
        allLatLngs.push(pt);

        const homeIcon = L.divIcon({
          className: 'tripsplit-home-pin',
          html: `<div style="display:flex;align-items:center;gap:4px;opacity:${
            isSpotlit ? 1 : 0.25
          };">
            <div style="width:16px;height:16px;border-radius:9999px;background:#fff;border:3px solid ${
              p.color
            };box-shadow:0 1px 4px rgba(15,23,42,0.3);"></div>
            <span style="background:rgba(255,255,255,0.92);color:#0f172a;padding:1px 6px;border-radius:9999px;font-size:10px;font-weight:700;border:1px solid ${
              p.color
            };white-space:nowrap;box-shadow:0 1px 3px rgba(15,23,42,0.12);">${escapeHtml(
            p.homeCity
          )}</span>
          </div>`,
          iconSize: [90, 20],
          iconAnchor: [8, 8],
        });

        L.marker(pt, { icon: homeIcon })
          .bindPopup(
            `<div style="font-family:Inter,sans-serif;font-size:12px;">
              <strong>${escapeHtml(p.homeCity)}</strong><br/>
              <span style="color:${p.color};font-weight:600;">[${p.number}] ${escapeHtml(
              p.name
            )}</span> starts &amp; returns here
            </div>`
          )
          .addTo(layerGroup);
      });

      // 4. Draw numbered main trip stop markers with join/leg/leave popups
      stops.forEach((stop, idx) => {
        const coords = stopCoords[idx];
        if (!coords) return;

        const pt = L.latLng(coords.lat, coords.lng);
        allLatLngs.push(pt);

        const isFirst = idx === 0;
        const isLast = idx === stops.length - 1 && stops.length > 1;
        const bg = isFirst ? '#059669' : isLast ? '#0f172a' : '#0f766e';

        const joiningHere = profiles.filter((p) => p.joinIndex === idx);
        const travelingNext = idx < stops.length - 1 ? legParticipants[idx] : [];
        const leavingHere = profiles.filter(
          (p) =>
            p.leaveIndex === idx &&
            (idx < stops.length - 1 ||
              Boolean(p.member.leftAt) ||
              (p.homeCity && !sameCityName(p.homeCity, stop.name)))
        );

        const joinDotsHtml = joiningHere
          .map(
            (p) =>
              `<span style="width:9px;height:9px;border-radius:9999px;background:${p.color};border:1.5px solid #fff;display:inline-block;"></span>`
          )
          .join('');

        const icon = L.divIcon({
          className: 'tripsplit-stop-pin',
          html: `<div style="position:relative;display:inline-flex;flex-direction:column;align-items:center;">
            <div style="width:28px;height:28px;border-radius:9999px;background:${bg};color:#fff;font-weight:700;font-size:12px;display:flex;align-items:center;justify-content:center;border:2.5px solid #fff;box-shadow:0 2px 6px rgba(15,23,42,0.38);">${
              idx + 1
            }</div>
            ${
              joinDotsHtml
                ? `<div style="display:flex;gap:2px;margin-top:2px;">${joinDotsHtml}</div>`
                : ''
            }
          </div>`,
          iconSize: [32, 38],
          iconAnchor: [16, 14],
          popupAnchor: [0, -14],
        });

        const nextStop = idx < stops.length - 1 ? stops[idx + 1] : null;
        const modeLabel =
          nextStop && TRAVEL_MODE_MAP[stop.travelModeToNext || 'car/cab']?.label;

        const joinsHtml = joiningHere.length
          ? `<div style="margin-top:5px;">
              <div style="font-size:10px;font-weight:700;color:#475569;text-transform:uppercase;">Joins Here</div>
              ${joiningHere
                .map((p) => {
                  const fromTxt =
                    p.homeCity && !sameCityName(p.homeCity, stop.name)
                      ? ` from ${escapeHtml(p.homeCity)} (${escapeHtml(
                          TRAVEL_MODE_MAP[p.inboundMode]?.shortLabel || p.inboundMode
                        )})`
                      : '';
                  return `<div style="font-size:11px;color:#0f172a;"><span style="color:${p.color};font-weight:700;">[${p.number}] ${escapeHtml(
                    p.name
                  )}</span>${fromTxt}</div>`;
                })
                .join('')}
            </div>`
          : '';

        const legHtml =
          nextStop && travelingNext.length
            ? `<div style="margin-top:5px;">
                <div style="font-size:10px;font-weight:700;color:#475569;text-transform:uppercase;">Next → ${escapeHtml(
                  nextStop.name
                )} (${escapeHtml(modeLabel)})</div>
                <div style="font-size:11px;color:#334155;">${travelingNext
                  .map(
                    (p) =>
                      `<span style="color:${p.color};font-weight:700;">[${p.number}] ${escapeHtml(
                        p.name
                      )}</span>`
                  )
                  .join(', ')}</div>
              </div>`
            : '';

        const leavesHtml = leavingHere.length
          ? `<div style="margin-top:5px;">
              <div style="font-size:10px;font-weight:700;color:#475569;text-transform:uppercase;">Departs Here</div>
              ${leavingHere
                .map((p) => {
                  const destTxt =
                    p.homeCity && !sameCityName(p.homeCity, stop.name)
                      ? ` → ${escapeHtml(p.homeCity)}`
                      : '';
                  return `<div style="font-size:11px;color:#0f172a;"><span style="color:${p.color};font-weight:700;">[${p.number}] ${escapeHtml(
                    p.name
                  )}</span>${destTxt}</div>`;
                })
                .join('')}
            </div>`
          : '';

        const popupHtml = `
          <div style="font-family:Inter,sans-serif;min-width:175px;max-width:240px;">
            <div style="font-weight:800;font-size:13px;color:#0f172a;">#${idx + 1} ${escapeHtml(
              stop.name
            )}</div>
            ${
              stop.duration
                ? `<div style="font-size:11px;color:#0369a1;margin-top:2px;">Stay: ${escapeHtml(
                    stop.duration
                  )}</div>`
                : ''
            }
            ${joinsHtml}
            ${legHtml}
            ${leavesHtml}
            ${
              stop.notes
                ? `<div style="font-size:11px;color:#64748b;margin-top:6px;border-top:1px solid #f1f5f9;padding-top:4px;">${escapeHtml(
                    stop.notes
                  )}</div>`
                : ''
            }
          </div>
        `;

        L.marker(pt, { icon }).bindPopup(popupHtml).addTo(layerGroup);
      });

      if (allLatLngs.length > 0) {
        const bounds = L.latLngBounds(allLatLngs);
        boundsRef.current = bounds;
        if (fitToBounds || !hasFittedRef.current) {
          hasFittedRef.current = true;
          if (allLatLngs.length === 1) {
            map.setView(allLatLngs[0], 7);
          } else {
            map.fitBounds(bounds, { padding: [38, 38], maxZoom: 10 });
          }
        }
      } else {
        boundsRef.current = null;
      }
    },
    [stops, profiles, coordsByPlaceKey, selectedMemberId]
  );

  // Redraw when data or spotlight changes
  useEffect(() => {
    drawMapLayers(true);
  }, [drawMapLayers]);

  // Recompute pixel-exact parallel offsets on zoomend
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return undefined;

    const handleZoom = () => drawMapLayers(false);
    map.on('zoomend', handleZoom);
    return () => {
      map.off('zoomend', handleZoom);
    };
  }, [drawMapLayers]);

  const handleRecenter = () => {
    if (!mapRef.current || !boundsRef.current) return;
    mapRef.current.fitBounds(boundsRef.current, { padding: [38, 38], maxZoom: 10 });
  };

  const resolvedStopCount = stops.filter((s) => coordsByPlaceKey[s.name?.trim().toLowerCase()]).length;

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 border-t-4 border-t-teal-500 bg-white/95 shadow-sm shadow-amber-900/5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
            <Globe2 className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Multi-Traveler Route Map
            </h3>
            <p className="text-[11px] text-slate-500">
              {resolvedStopCount}/{stops.length} stops pinned · Solid = shared legs · Dashed =
              home inbound/return
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {geocoding && (
            <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-1 text-[11px] font-medium text-sky-700">
              <Loader2 className="h-3 w-3 animate-spin" /> Locating...
            </span>
          )}
          <button
            type="button"
            onClick={handleRecenter}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
          >
            <LocateFixed className="h-3.5 w-3.5" /> Fit All Paths
          </button>
        </div>
      </div>

      <div className="relative isolate z-10">
        <div ref={containerRef} className="z-0 h-80 w-full sm:h-[420px]" />

        {/* Compact Floating Color Legend (Bottom-Left) */}
        {profiles.length > 0 && (
          <div className="absolute bottom-3 left-3 z-[1000] max-w-[235px] rounded-xl border border-slate-200/90 bg-white/90 p-2 text-[11px] shadow-md backdrop-blur-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold uppercase tracking-wide text-slate-600 text-[10px]">
                Legend
              </span>
              <div className="flex items-center gap-1">
                {selectedMemberId && (
                  <button
                    type="button"
                    onClick={() => onSelectMember?.(null)}
                    className="rounded-md bg-slate-900 px-1.5 py-0.5 text-[10px] font-semibold text-white hover:bg-slate-700"
                  >
                    All
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setLegendCollapsed((prev) => !prev)}
                  aria-label={legendCollapsed ? 'Expand map legend' : 'Collapse map legend'}
                  title={legendCollapsed ? 'Expand legend' : 'Collapse legend'}
                  className="rounded-md p-0.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                >
                  {legendCollapsed ? (
                    <ChevronUp className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>

            {!legendCollapsed && (
              <>
                <div className="mt-1.5 max-h-32 space-y-0.5 overflow-y-auto pr-0.5">
                  {profiles.map((p) => {
                    const isSelected = selectedMemberId === p.memberId;
                    const isDimmed = Boolean(selectedMemberId) && !isSelected;
                    return (
                      <button
                        key={p.memberId}
                        type="button"
                        onClick={() =>
                          onSelectMember?.(isSelected ? null : p.memberId)
                        }
                        className={`flex w-full items-center gap-1.5 rounded-lg px-1.5 py-0.5 text-left transition ${
                          isSelected
                            ? 'bg-slate-900/10 font-bold text-slate-900 ring-1 ring-slate-300'
                            : 'hover:bg-slate-100/80 text-slate-800'
                        } ${isDimmed ? 'opacity-45' : 'opacity-100'}`}
                      >
                        <span
                          className="h-1 w-3.5 shrink-0 rounded-full"
                          style={{ backgroundColor: p.color }}
                        />
                        <span
                          className="font-mono text-[10px] font-bold"
                          style={{ color: p.color }}
                        >
                          [{p.number}]
                        </span>
                        <span className="truncate font-medium">{p.name}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="mt-1.5 flex items-center gap-2 border-t border-slate-200/80 pt-1 text-[9.5px] font-medium text-slate-500 whitespace-nowrap">
                  <span>━━ Shared route</span>
                  <span>┅┅ Home inbound/return</span>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {missingPlaces.length > 0 && !geocoding && (
        <div className="flex items-center gap-2 border-t border-amber-100 bg-amber-50/80 px-4 py-2 text-[11px] text-amber-800">
          <MapPinOff className="h-3.5 w-3.5 shrink-0" />
          <span>
            Offline/unrecognized city: <strong>{missingPlaces.join(', ')}</strong>. Use standard
            city names to plot on the map.
          </span>
        </div>
      )}
    </div>
  );
}

export default memo(RouteMap);
