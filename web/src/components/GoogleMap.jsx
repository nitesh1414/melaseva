import { GoogleMap, Marker, InfoWindow, useJsApiLoader, OverlayView } from '@react-google-maps/api';
import { useState, useMemo, useEffect } from 'react';
import { FiMapPin, FiExternalLink } from 'react-icons/fi';

const GOOGLE_MAPS_LIBRARIES = ['places'];

const defaultContainerStyle = { width: '100%', height: '100%' };

/**
 * Reusable Google Map component.
 *
 * Props:
 *   markers: [{ lat, lng, label?, color?, info? }]
 *   center:  { lat, lng }  (auto-calculated from markers if omitted)
 *   zoom:    number (default 15)
 *   height:  CSS height string (default '300px')
 *   className: optional extra class on wrapper
 *   onClickMarker: (marker) => void
 */
export default function GoogleMapView({ markers = [], center, zoom = 15, height = '300px', className = '', onClickMarker }) {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';

  const { isLoaded, loadError } = useJsApiLoader({
    googleMapsApiKey: apiKey,
    libraries: GOOGLE_MAPS_LIBRARIES,
  });

  // If the Maps script never arrives (offline, blocked, bad key) the spinner
  // would spin forever and the page would look empty. After a grace period we
  // show the coordinate fallback instead, which stays useful.
  const [timedOut, setTimedOut] = useState(false);
  useEffect(() => {
    if (isLoaded || loadError) return undefined;
    const t = setTimeout(() => setTimedOut(true), 7000);
    return () => clearTimeout(t);
  }, [isLoaded, loadError]);
  const mapUnavailable = !isLoaded && (loadError || timedOut);

  const mapCenter = useMemo(() => {
    if (center) return center;
    if (markers.length > 0) {
      if (markers.length === 1) return { lat: markers[0].lat, lng: markers[0].lng };
      // Centre on the cluster's midpoint so the whole spread is visible.
      const lats = markers.map((m) => m.lat);
      const lngs = markers.map((m) => m.lng);
      return {
        lat: (Math.min(...lats) + Math.max(...lats)) / 2,
        lng: (Math.min(...lngs) + Math.max(...lngs)) / 2,
      };
    }
    return { lat: 21.1458, lng: 79.0882 }; // Nagpur default
  }, [center, markers]);

  if (!apiKey) {
    return (
      <div className={`bg-gray-100 flex flex-col items-center justify-center rounded-lg border-2 border-dashed border-gray-300 ${className}`} style={{ height }}>
        <FiMapPin size={32} className="text-gray-400 mb-2" />
        <p className="text-sm text-gray-500 text-center px-4">
          Set <code className="bg-gray-200 px-1 rounded">VITE_GOOGLE_MAPS_API_KEY</code> in <code className="bg-gray-200 px-1 rounded">web/.env</code> to enable map
        </p>
        {markers.length > 0 && (
          <div className="mt-3 space-y-1 text-center">
            {markers.map((m, i) => (
              <a key={i} href={`https://www.google.com/maps?q=${m.lat},${m.lng}`} target="_blank" rel="noopener noreferrer"
                className="block text-xs text-blue-600 hover:underline font-mono">
                📍 {m.lat.toFixed(6)}, {m.lng.toFixed(6)} {m.label ? `— ${m.label}` : ''}
              </a>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (mapUnavailable) {
    return (
      <div
        className={`bg-slate-50 flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 ${className}`}
        style={{ height }}
      >
        <FiMapPin size={26} className="text-slate-300 mb-2" />
        <p className="text-xs text-slate-500 text-center px-4 max-w-sm">
          The Google Maps script could not be loaded. Every point is still listed below with exact coordinates.
        </p>
        {markers.length > 0 && (
          <div className="mt-3 max-h-40 overflow-y-auto w-full px-4 space-y-1">
            {markers.slice(0, 25).map((m, i) => (
              <a
                key={i}
                href={`https://www.google.com/maps?q=${m.lat},${m.lng}`}
                target="_blank"
                rel="noopener noreferrer"
                className="block text-[11px] text-brand-600 hover:underline font-mono truncate"
              >
                📍 {Number(m.lat).toFixed(6)}, {Number(m.lng).toFixed(6)}
                {m.title || m.label ? ` — ${m.title || m.label}` : ''}
              </a>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (!isLoaded) {
    return <div className={`bg-slate-50 flex items-center justify-center rounded-xl ${className}`} style={{ height }}>
      <div className="w-6 h-6 rounded-full border-2 border-brand-500 border-t-transparent animate-spin" />
    </div>;
  }

  return (
    <GoogleMap
      mapContainerStyle={defaultContainerStyle}
      center={mapCenter}
      zoom={zoom}
      options={{
        disableDefaultUI: false,
        zoomControl: true,
        streetViewControl: false,
        fullscreenControl: true,
        mapTypeControl: false,
      }}
    >
      {markers.map((m, i) => (
        <Marker
          key={m.id || i}
          position={{ lat: m.lat, lng: m.lng }}
          icon={m.icon}
          title={m.title || m.label}
          zIndex={m.zIndex}
          label={m.icon ? undefined : (m.label ? { text: m.label, color: '#fff' } : undefined)}
          onClick={() => onClickMarker?.(m)}
        />
      ))}
    </GoogleMap>
  );
}

/**
 * Clickable GPS coordinate — opens Google Maps on click.
 */
export function CoordinateLink({ lat, lng, label, className = '' }) {
  if (lat == null || lng == null) return null;
  const url = `https://www.google.com/maps?q=${lat},${lng}`;
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className={`inline-flex items-center gap-1 text-blue-600 hover:text-blue-800 hover:underline font-mono text-xs ${className}`}
      title="Open in Google Maps"
    >
      <FiMapPin size={11} />
      <span>{Number(lat).toFixed(6)}, {Number(lng).toFixed(6)}</span>
      <FiExternalLink size={10} className="opacity-50" />
      {label && <span className="text-gray-500 font-sans ml-1">({label})</span>}
    </a>
  );
}
