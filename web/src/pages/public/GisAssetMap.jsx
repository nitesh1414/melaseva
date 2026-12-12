import { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { FiMapPin, FiX, FiSearch, FiLayers, FiCrosshair, FiExternalLink, FiNavigation } from 'react-icons/fi';
import { useJsApiLoader } from '@react-google-maps/api';
import { markerIcon, typeMeta, accuracyBand } from '../../components/map/pinStyles';
import api, { gisMapAPI } from '../../services/api';
import GoogleMapView from '../../components/GoogleMap';

/**
 * Live GIS-tagged asset map.
 *
 * Requirement: "All assets whose QR is tagged with GIS will be shown in pin
 * location on google map wherever is showing." Every pin is placed at the
 * exact coordinates staff captured on site when they scanned and tagged the
 * QR, so the map reflects ground truth rather than an address guess.
 */


const ACCURACY_TONE = {
  emerald: 'bg-emerald-50 text-emerald-700',
  sky: 'bg-sky-50 text-sky-700',
  amber: 'bg-amber-50 text-amber-700',
  rose: 'bg-rose-50 text-rose-700',
  slate: 'bg-slate-100 text-slate-600',
};

/** One-tap street-level view of the exact tagged point. */
function mapsUrl(lat, lng) {
  return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}&zoom=19`;
}

export default function GisAssetMap() {
  const { isLoaded: mapsLoaded } = useJsApiLoader({
    googleMapsApiKey: import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '',
    libraries: ['places'],
  });
  const [selected, setSelected] = useState(null);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');

  const { data: event } = useQuery({
    queryKey: ['activeEvent'],
    queryFn: () => api.get('/events/public/active').then((r) => r.data.data),
  });
  const eventId = event?._id || event?.[0]?._id;

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['gisTaggedAssets', eventId],
    queryFn: () => gisMapAPI.taggedAssets(eventId).then((r) => r.data.data),
    enabled: !!eventId,
  });

  const pins = data?.pins || [];
  const counts = data?.counts;

  const assetTypes = useMemo(
    () => [...new Set(pins.map((p) => p.assetType).filter(Boolean))].sort(),
    [pins],
  );

  const filtered = useMemo(() => pins.filter((p) => {
    if (typeFilter && p.assetType !== typeFilter) return false;
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return [p.name, p.assetId, p.qrCode, p.poleNumber, p.address, p.department]
      .filter(Boolean).some((v) => String(v).toLowerCase().includes(q));
  }), [pins, search, typeFilter]);

  const markers = useMemo(() => filtered
    .filter((p) => Array.isArray(p.coordinates) && p.coordinates.length === 2)
    .map((p) => ({
      id: p.id,
      lat: p.coordinates[1],
      lng: p.coordinates[0],
      title: `${p.name || p.qrCode}${p.gpsAccuracy != null ? ` · ±${Math.round(p.gpsAccuracy)} m` : ''}`,
      // A pin carries its type's glyph/colour and its own accuracy halo, so a
      // rough GPS fix looks rough instead of pretending to be exact.
      icon: mapsLoaded
        ? markerIcon(window.google, {
          type: p.kind === 'QR_ONLY' ? 'SIGN_BOARD' : p.assetType,
          selected: selected?.id === p.id,
          accuracy: p.gpsAccuracy,
        })
        : undefined,
      zIndex: selected?.id === p.id ? 1000 : undefined,
      asset: p,
    })), [filtered, selected, mapsLoaded]);

  const center = useMemo(() => {
    if (event?.location?.latitude) {
      return { lat: event.location.latitude, lng: event.location.longitude };
    }
    if (markers[0]) return { lat: markers[0].lat, lng: markers[0].lng };
    return undefined;
  }, [event, markers]);

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="bg-white border-b border-slate-200 px-4 py-3">
        <div className="max-w-6xl mx-auto flex items-center justify-between flex-wrap gap-3">
          <div>
            <h1 className="text-lg font-bold text-slate-800 flex items-center gap-2">
              <FiMapPin className="text-blue-600" /> GIS Tagged Assets
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Pins show the exact GPS a staff member captured while tagging the QR on site
            </p>
          </div>
          <div className="flex items-center gap-2">
            {counts && (
              <span className="text-xs px-3 py-1.5 rounded-full bg-blue-50 text-blue-700 font-semibold">
                {counts.taggedAssets} of {counts.totalAssets} assets tagged
              </span>
            )}
            <button
              type="button"
              onClick={() => refetch()}
              className="text-xs px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 font-semibold text-slate-700"
            >
              Refresh
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto p-4 grid lg:grid-cols-3 gap-4">
        {/* Map */}
        <div className="lg:col-span-2 bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
          <div style={{ height: 520 }}>
            {isLoading ? (
              <div className="h-full flex items-center justify-center text-slate-400 text-sm">
                Loading tagged assets…
              </div>
            ) : markers.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-slate-400 px-6 text-center">
                <FiMapPin size={30} />
                <p className="mt-3 text-sm">
                  No GIS-tagged assets yet. Staff tag them by scanning the QR on site
                  in the mobile app.
                </p>
              </div>
            ) : (
              <GoogleMapView
                markers={markers}
                center={center}
                zoom={15}
                height="520px"
                onClickMarker={(m) => setSelected(m.asset)}
              />
            )}
          </div>
        </div>

        {/* Pin list / filters */}
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 flex flex-col" style={{ maxHeight: 560 }}>
          <div className="relative mb-3">
            <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search asset, QR, pole, address…"
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="flex items-center gap-2 mb-3 flex-wrap">
            <FiLayers size={13} className="text-slate-400" />
            <button
              type="button"
              onClick={() => setTypeFilter('')}
              className={`text-xs px-2 py-1 rounded-full font-semibold ${
                !typeFilter ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'
              }`}
            >
              All
            </button>
            {assetTypes.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTypeFilter(typeFilter === t ? '' : t)}
                className={`text-xs px-2 py-1 rounded-full font-semibold ${
                  typeFilter === t ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'
                }`}
              >
                {typeMeta(t).glyph} {t.replace(/_/g, ' ').toLowerCase()}
              </button>
            ))}
          </div>

          <div className="overflow-y-auto flex-1 -mx-1 px-1">
            {filtered.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-8">No assets match.</p>
            ) : (
              filtered.map((p) => (
                <button
                  key={`${p.id}-${p.qrCode || ''}`}
                  type="button"
                  onClick={() => setSelected(p)}
                  className={`w-full text-left p-2.5 rounded-lg mb-1.5 border transition ${
                    selected?.id === p.id
                      ? 'border-blue-300 bg-blue-50'
                      : 'border-slate-100 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-start gap-2">
                    <span
                      className="grid place-items-center w-7 h-7 rounded-lg text-sm leading-none flex-shrink-0 mt-0.5"
                      style={{ backgroundColor: `${typeMeta(p.assetType).color}1a`, color: typeMeta(p.assetType).color }}
                    >
                      {typeMeta(p.assetType).glyph}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-slate-800 truncate">
                        {p.name || p.qrCode}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {[p.assetId, p.qrCode, p.poleNumber ? `Pole ${p.poleNumber}` : null]
                          .filter(Boolean).join(' · ')}
                      </p>
                      {p.address && (
                        <p className="text-[11px] text-slate-400 truncate">{p.address}</p>
                      )}
                      <span className={`inline-flex items-center gap-1 mt-1 px-1.5 py-0.5 rounded text-[10px] font-semibold ${ACCURACY_TONE[accuracyBand(p.gpsAccuracy).tone]}`}>
                        <FiCrosshair size={9} />
                        {accuracyBand(p.gpsAccuracy).label}
                      </span>
                    </div>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Selected pin detail */}
      {selected && (
        <div className="fixed inset-0 bg-black/40 flex items-end sm:items-center justify-center z-50 p-0 sm:p-4"
          onClick={() => setSelected(null)}>
          <div className="bg-white w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl shadow-xl p-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-bold text-slate-800">{selected.name || selected.qrCode}</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {selected.kind === 'QR_ONLY' ? 'Pole QR (not linked to an asset)' : selected.assetId}
                </p>
              </div>
              <button type="button" onClick={() => setSelected(null)} className="text-slate-400 hover:text-slate-600">
                <FiX size={20} />
              </button>
            </div>

            <dl className="mt-4 space-y-2 text-sm">
              <Row label="QR code" value={selected.qrCode} mono />
              {selected.poleNumber && <Row label="Pole number" value={selected.poleNumber} />}
              {selected.department && <Row label="Department" value={selected.department} />}
              {selected.assetType && <Row label="Type" value={String(selected.assetType).replace(/_/g, ' ')} />}
              {selected.address && <Row label="Tagged address" value={selected.address} />}
              <Row
                label="Coordinates"
                value={selected.coordinates
                  ? `${selected.coordinates[1].toFixed(6)}, ${selected.coordinates[0].toFixed(6)}`
                  : '—'}
                mono
              />
              {selected.gpsAccuracy != null && (
                <Row label="GPS accuracy" value={`±${Math.round(selected.gpsAccuracy)} m`} />
              )}
              {selected.taggedAt && (
                <Row label="Tagged on" value={new Date(selected.taggedAt).toLocaleString()} />
              )}
            </dl>

            {selected.gpsAccuracy != null && (
              <div className={`mt-3 flex items-start gap-2 rounded-lg px-3 py-2 ${ACCURACY_TONE[accuracyBand(selected.gpsAccuracy).tone]}`}>
                <FiCrosshair size={14} className="mt-0.5 flex-shrink-0" />
                <p className="text-[11px] leading-relaxed">
                  <strong>{accuracyBand(selected.gpsAccuracy).label}.</strong>{' '}
                  {Number(selected.gpsAccuracy) <= 25
                    ? 'The pin sits at the captured GPS point.'
                    : 'The fix was coarse, so the true position may be up to this far from the pin — treat the ring as the search area.'}
                </p>
              </div>
            )}

            <div className="mt-4 flex gap-2">
              <a
                href={mapsUrl(selected.coordinates?.[1], selected.coordinates?.[0])}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 text-center text-sm font-semibold bg-blue-600 text-white py-2.5 rounded-lg hover:bg-blue-700"
              >
                <FiNavigation size={13} className="inline mr-1" /> Street level
              </a>
              {selected.qrCode && (
                <Link
                  to={`/asset/${selected.qrCode}`}
                  className="flex-1 text-center text-sm font-semibold bg-slate-100 text-slate-700 py-2.5 rounded-lg hover:bg-slate-200"
                >
                  View asset
                </Link>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Row({ label, value, mono }) {
  if (!value) return null;
  return (
    <div className="flex items-start justify-between gap-3">
      <dt className="text-slate-500 text-xs shrink-0">{label}</dt>
      <dd className={`text-right text-slate-800 text-xs ${mono ? 'font-mono' : ''}`}>{value}</dd>
    </div>
  );
}
