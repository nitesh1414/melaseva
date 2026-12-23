import { useState, useCallback, useRef, useEffect } from 'react';
import { GoogleMap, MarkerF, useJsApiLoader, Autocomplete } from '@react-google-maps/api';
import { FiMapPin, FiX, FiNavigation, FiCheck, FiExternalLink, FiSearch } from 'react-icons/fi';
import toast from 'react-hot-toast';

const LIBRARIES = ['places'];
const DEFAULT_CENTER = { lat: 21.1458, lng: 79.0882 }; // Nagpur

/**
 * Full-screen map modal to PIN an exact location.
 *
 * With VITE_GOOGLE_MAPS_API_KEY set → interactive Google Map:
 *   click anywhere to drop the pin, drag the pin to fine-tune,
 *   search places (Google Autocomplete), use current GPS, reverse-geocode address.
 *
 * Without a key → graceful fallback:
 *   "Open Google Maps" (right-click → copy coordinates), paste coordinates,
 *   place search via OpenStreetMap Nominatim, live OSM preview.
 */
export default function MapPickerModal({ open, onClose, value, onConfirm, title = 'Pin Location on Map' }) {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';
  const { isLoaded } = useJsApiLoader({
    googleMapsApiKey: apiKey,
    libraries: LIBRARIES,
  });

  const initial = value?.latitude && value?.longitude
    ? { lat: parseFloat(value.latitude), lng: parseFloat(value.longitude) }
    : null;

  const [pin, setPin] = useState(initial);
  const [address, setAddress] = useState(value?.address || '');
  const [manualLat, setManualLat] = useState(initial ? String(initial.lat) : '');
  const [manualLng, setManualLng] = useState(initial ? String(initial.lng) : '');
  const [searchText, setSearchText] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const mapRef = useRef(null);
  const autocompleteRef = useRef(null);

  useEffect(() => {
    if (open) {
      const p = value?.latitude && value?.longitude
        ? { lat: parseFloat(value.latitude), lng: parseFloat(value.longitude) }
        : null;
      setPin(p);
      setAddress(value?.address || '');
      setManualLat(p ? String(p.lat) : '');
      setManualLng(p ? String(p.lng) : '');
    }
  }, [open]);

  const reverseGeocode = useCallback(async (lat, lng) => {
    // Google geocoder when available, otherwise Nominatim
    if (apiKey && window.google?.maps) {
      try {
        const geocoder = new window.google.maps.Geocoder();
        const { results } = await geocoder.geocode({ location: { lat, lng } });
        if (results?.[0]?.formatted_address) {
          setAddress(results[0].formatted_address);
          return;
        }
      } catch (e) { /* fall through to OSM */ }
    }
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`);
      const data = await res.json();
      if (data?.display_name) setAddress(data.display_name);
    } catch (e) { /* keep existing address */ }
  }, [apiKey]);

  const dropPin = useCallback((lat, lng, opts = {}) => {
    const p = { lat, lng };
    setPin(p);
    setManualLat(lat.toFixed(6));
    setManualLng(lng.toFixed(6));
    if (opts.address !== undefined) setAddress(opts.address);
    else reverseGeocode(lat, lng);
    if (opts.pan && mapRef.current) mapRef.current.panTo(p);
  }, [reverseGeocode]);

  const handleMapClick = useCallback((e) => {
    dropPin(e.latLng.lat(), e.latLng.lng());
  }, [dropPin]);

  const handleMarkerDrag = useCallback((e) => {
    dropPin(e.latLng.lat(), e.latLng.lng());
  }, [dropPin]);

  const handlePlaceChanged = () => {
    const place = autocompleteRef.current?.getPlace();
    if (place?.geometry?.location) {
      dropPin(place.geometry.location.lat(), place.geometry.location.lng(), {
        address: place.formatted_address || place.name || '',
        pan: true,
      });
      if (mapRef.current) mapRef.current.setZoom(17);
    }
  };

  const handleCurrentLocation = () => {
    if (!navigator.geolocation) {
      toast.error('Geolocation is not supported by this browser');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        dropPin(pos.coords.latitude, pos.coords.longitude, { pan: true });
        if (mapRef.current) mapRef.current.setZoom(17);
        toast.success('Current location pinned');
      },
      (err) => toast.error('Unable to get current location: ' + err.message),
      { enableHighAccuracy: true, timeout: 15000 }
    );
  };

  // Fallback place search (Nominatim) — used when no Google key
  const searchPlaces = async () => {
    if (!searchText.trim() || searchText.trim().length < 3) return;
    setSearching(true);
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(searchText)}&limit=5`);
      const data = await res.json();
      setSearchResults(data || []);
    } catch (e) {
      toast.error('Place search failed');
    } finally {
      setSearching(false);
    }
  };

  const applyManualCoords = () => {
    const lat = parseFloat(manualLat);
    const lng = parseFloat(manualLng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      toast.error('Enter valid latitude (-90..90) and longitude (-180..180)');
      return;
    }
    dropPin(lat, lng, { pan: true });
    toast.success('Coordinates applied — verify the pin');
  };

  const handleConfirm = () => {
    if (!pin) {
      toast.error('Please pin a location on the map first');
      return;
    }
    onConfirm({ latitude: pin.lat, longitude: pin.lng, address });
    onClose();
  };

  if (!open) return null;

  const mapsExternalUrl = pin
    ? `https://www.google.com/maps?q=${pin.lat},${pin.lng}`
    : 'https://www.google.com/maps';

  return (
    <div className="fixed inset-0 z-[60] bg-black/60 flex items-center justify-center p-2 sm:p-4">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-4xl max-h-[95vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b bg-primary-700 text-white">
          <h3 className="font-semibold flex items-center gap-2"><FiMapPin /> {title}</h3>
          <button onClick={onClose} className="text-white/80 hover:text-white"><FiX size={22} /></button>
        </div>

        {/* Search + actions */}
        <div className="px-4 py-3 border-b flex flex-col sm:flex-row gap-2">
          {apiKey && isLoaded ? (
            <Autocomplete onLoad={(a) => (autocompleteRef.current = a)} onPlaceChanged={handlePlaceChanged} className="flex-1">
              <input
                type="text"
                placeholder="Search a place (Google Places)…"
                className="input w-full"
              />
            </Autocomplete>
          ) : (
            <div className="flex-1 flex gap-2">
              <input
                type="text"
                placeholder="Search a place…"
                className="input flex-1"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), searchPlaces())}
              />
              <button type="button" onClick={searchPlaces} className="btn-secondary px-3" title="Search">
                <FiSearch size={16} />
              </button>
            </div>
          )}
          <button type="button" onClick={handleCurrentLocation} className="btn-secondary flex items-center gap-2 text-sm whitespace-nowrap">
            <FiNavigation size={15} /> My Location
          </button>
          <a href={mapsExternalUrl} target="_blank" rel="noopener noreferrer" className="btn-secondary flex items-center gap-2 text-sm whitespace-nowrap">
            <FiExternalLink size={15} /> Open Google Maps
          </a>
        </div>

        {/* Search results (fallback mode) */}
        {!apiKey && searchResults.length > 0 && (
          <div className="max-h-40 overflow-y-auto border-b bg-gray-50">
            {searching && <p className="px-4 py-2 text-sm text-gray-500">Searching…</p>}
            {searchResults.map((r, i) => (
              <button
                key={i}
                type="button"
                onClick={() => {
                  dropPin(parseFloat(r.lat), parseFloat(r.lon), { address: r.display_name, pan: true });
                  setSearchResults([]);
                }}
                className="w-full text-left px-4 py-2 text-sm hover:bg-white border-b last:border-0 flex items-start gap-2"
              >
                <FiMapPin className="mt-0.5 text-gray-400 flex-shrink-0" size={14} />
                <span className="truncate">{r.display_name}</span>
              </button>
            ))}
          </div>
        )}

        {/* Map area */}
        <div className="flex-1 min-h-[320px] relative">
          {apiKey ? (
            isLoaded ? (
              <GoogleMap
                mapContainerStyle={{ width: '100%', height: '100%', minHeight: 320 }}
                center={pin || DEFAULT_CENTER}
                zoom={pin ? 16 : 12}
                onLoad={(m) => (mapRef.current = m)}
                onClick={handleMapClick}
                options={{ streetViewControl: false, mapTypeControl: true, fullscreenControl: false }}
              >
                {pin && (
                  <MarkerF
                    position={pin}
                    draggable
                    onDragEnd={handleMarkerDrag}
                    title="Drag to fine-tune the location"
                  />
                )}
              </GoogleMap>
            ) : (
              <div className="h-full flex items-center justify-center bg-gray-100">
                <div className="animate-spin h-8 w-8 border-2 border-primary-600 rounded-full border-t-transparent" />
              </div>
            )
          ) : (
            /* No API key → OSM preview + Google Maps pin helper */
            <div className="h-full grid grid-rows-[auto_1fr]">
              <div className="px-4 py-2 bg-amber-50 border-b border-amber-200 text-xs text-amber-800">
                <strong>Tip:</strong> click <em>Open Google Maps</em>, right-click your exact spot → click the coordinates to copy them,
                then paste below and press <em>Apply</em>. (Set <code>VITE_GOOGLE_MAPS_API_KEY</code> in <code>web/.env</code> for click-to-pin directly on Google Map.)
              </div>
              {pin ? (
                <iframe
                  title="Location preview"
                  className="w-full h-full min-h-[280px] border-0"
                  src={`https://www.openstreetmap.org/export/embed.html?bbox=${pin.lng - 0.005},${pin.lat - 0.003},${pin.lng + 0.005},${pin.lat + 0.003}&layer=mapnik&marker=${pin.lat},${pin.lng}`}
                />
              ) : (
                <div className="flex flex-col items-center justify-center text-gray-400 bg-gray-50 min-h-[280px]">
                  <FiMapPin size={40} className="mb-2" />
                  <p className="text-sm">Search a place or paste coordinates to preview the pin</p>
                </div>
              )}
            </div>
          )}
          {apiKey && isLoaded && !pin && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 bg-black/70 text-white text-sm px-4 py-2 rounded-full pointer-events-none">
              Click on the map to drop the pin 📍
            </div>
          )}
        </div>

        {/* Coordinates + address + confirm */}
        <div className="px-4 py-3 border-t space-y-2 bg-gray-50">
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              className="input sm:w-40"
              placeholder="Latitude"
              value={manualLat}
              onChange={(e) => setManualLat(e.target.value)}
            />
            <input
              className="input sm:w-40"
              placeholder="Longitude"
              value={manualLng}
              onChange={(e) => setManualLng(e.target.value)}
            />
            <button type="button" onClick={applyManualCoords} className="btn-secondary text-sm whitespace-nowrap">Apply</button>
            <input
              className="input flex-1"
              placeholder="Address / landmark (auto-filled, editable)"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
            />
          </div>
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-gray-500">
              {pin ? <>Pinned: <span className="font-mono">{pin.lat.toFixed(6)}, {pin.lng.toFixed(6)}</span>{apiKey ? ' — drag the pin to adjust' : ''}</> : 'No location pinned yet'}
            </p>
            <div className="flex gap-2">
              <button type="button" onClick={onClose} className="btn-secondary">Cancel</button>
              <button type="button" onClick={handleConfirm} disabled={!pin} className="btn-primary flex items-center gap-2 disabled:opacity-50">
                <FiCheck /> Confirm Location
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
