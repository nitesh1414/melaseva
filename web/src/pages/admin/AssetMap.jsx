import { useState, useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import { GoogleMap, Marker, InfoWindow, useJsApiLoader } from '@react-google-maps/api';
import { assetAPI, facilityAPI, complaintAPI, qrCodeAPI } from '../../services/api';
import { useAuthStore } from '../../contexts/AuthContext';
import { FiExternalLink } from 'react-icons/fi';

const typeColors = {
  ELECTRICAL_POLE: '#f59e0b', STREET_LIGHT: '#fbbf24', DISTRIBUTION_BOX: '#ef4444',
  TRANSFORMER: '#dc2626', SUBSTATION: '#b91c1c', WATER_POINT: '#3b82f6',
  TOILET: '#06b6d4', SHELTER: '#8b5cf6', PARKING: '#6366f1', HOSPITAL: '#ef4444',
  POLICE_POST: '#1d4ed8', FIRE_STATION: '#dc2626',
};

const complaintStatusColors = {
  NEW: '#3b82f6', ASSIGNED: '#f59e0b', IN_PROGRESS: '#f97316',
  RESOLVED: '#10b981', CLOSED: '#6b7280', ESCALATED: '#ef4444',
};

export default function AssetMap() {
  const user = useAuthStore((state) => state.user);
  const eventId = user?.event?._id || user?.event;
  const [layers, setLayers] = useState({ assets: true, qrCodes: true, facilities: true, complaints: false });
  const [assetTypeFilter, setAssetTypeFilter] = useState('');
  const [selected, setSelected] = useState(null);

  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';
  const { isLoaded } = useJsApiLoader({ googleMapsApiKey: apiKey, libraries: ['places'] });

  const { data: assets } = useQuery({
    queryKey: ['assetMap', eventId, assetTypeFilter],
    queryFn: () => assetAPI.map(eventId, { assetType: assetTypeFilter }).then(res => res.data.data),
    enabled: !!eventId && layers.assets,
  });

  const { data: qrCodeMapData } = useQuery({
    queryKey: ['qrCodeMap', eventId],
    queryFn: () => qrCodeAPI.map(eventId).then(res => res.data.data),
    enabled: !!eventId && layers.qrCodes,
  });

  const { data: facilities } = useQuery({
    queryKey: ['facilityMap', eventId],
    queryFn: () => facilityAPI.map(eventId).then(res => res.data.data),
    enabled: !!eventId && layers.facilities,
  });

  const { data: complaints } = useQuery({
    queryKey: ['complaintMap', eventId],
    queryFn: () => complaintAPI.map(eventId).then(res => res.data.data),
    enabled: !!eventId && layers.complaints,
  });

  // Build all markers for the map
  const allMarkers = [];
  if (layers.assets) {
    (assets || []).forEach(a => allMarkers.push({
      id: `a_${a.id}`, type: 'asset', lat: a.coordinates[1], lng: a.coordinates[0],
      color: typeColors[a.assetType] || '#6b7280',
      info: { title: a.assetId, lines: [`Type: ${a.assetType?.replace(/_/g, ' ')}`, `Pole: ${a.poleNumber || 'N/A'}`, `Status: ${a.status}`] },
    }));
  }
  if (layers.qrCodes) {
    (qrCodeMapData || []).forEach(qr => allMarkers.push({
      id: `qr_${qr.id}`, type: 'qr', lat: qr.coordinates[1], lng: qr.coordinates[0],
      color: qr.bindingStatus === 'BOUND' ? '#1d4ed8' : '#f59e0b',
      info: { title: `QR: ${qr.code}`, lines: [`Pole #${qr.poleNumber}`, `Status: ${qr.bindingStatus}`, qr.assetId ? `Asset: ${qr.assetId}` : null].filter(Boolean) },
    }));
  }
  if (layers.facilities) {
    (facilities || []).forEach(f => allMarkers.push({
      id: `f_${f.id}`, type: 'facility', lat: f.coordinates[1], lng: f.coordinates[0],
      color: '#06b6d4',
      info: { title: f.name, lines: [`Type: ${f.type}`, f.contactNumber || null].filter(Boolean) },
    }));
  }
  if (layers.complaints) {
    (complaints || []).forEach(c => allMarkers.push({
      id: `c_${c.id}`, type: 'complaint', lat: c.coordinates[1], lng: c.coordinates[0],
      color: complaintStatusColors[c.status] || '#6b7280',
      info: { title: c.complaintNumber, lines: [c.category, `Status: ${c.status}`, `Priority: ${c.priority}`] },
    }));
  }

  const center = allMarkers.length > 0 ? { lat: allMarkers[0].lat, lng: allMarkers[0].lng } : { lat: 21.1458, lng: 79.0882 };

  if (!apiKey) {
    return (
      <div className="card text-center py-12">
        <p className="text-gray-500">Set <code className="bg-gray-100 text-gray-800 px-1 rounded">VITE_GOOGLE_MAPS_API_KEY</code> in <code className="bg-gray-100 text-gray-800 px-1 rounded">web/.env</code> to enable map</p>
        <p className="text-sm text-ink-400 mt-2">{allMarkers.length} points to display</p>
      </div>
    );
  }

  if (!isLoaded) {
    return <div className="flex justify-center py-12"><div className="animate-spin h-8 w-8 border-2 border-primary-600 rounded-full border-t-transparent" /></div>;
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <h2 className="text-xl font-bold">GIS Dashboard</h2>
        <div className="flex items-center space-x-4">
          <label className="flex items-center text-sm"><input type="checkbox" checked={layers.assets} onChange={(e) => setLayers({...layers, assets: e.target.checked})} className="mr-2" />Assets</label>
          <label className="flex items-center text-sm"><input type="checkbox" checked={layers.qrCodes} onChange={(e) => setLayers({...layers, qrCodes: e.target.checked})} className="mr-2" />
            <span className="inline-block w-3 h-3 bg-blue-600 rounded-sm mr-1"></span>QR Codes
          </label>
          <label className="flex items-center text-sm"><input type="checkbox" checked={layers.facilities} onChange={(e) => setLayers({...layers, facilities: e.target.checked})} className="mr-2" />Facilities</label>
          <label className="flex items-center text-sm"><input type="checkbox" checked={layers.complaints} onChange={(e) => setLayers({...layers, complaints: e.target.checked})} className="mr-2" />Complaints</label>
          <select className="input w-auto text-sm" value={assetTypeFilter} onChange={(e) => setAssetTypeFilter(e.target.value)} aria-label="All Asset Types">
            <option value="">All Asset Types</option>
            {['ELECTRICAL_POLE', 'STREET_LIGHT', 'DISTRIBUTION_BOX', 'TRANSFORMER'].map(t => (
              <option key={t} value={t}>{t.replace(/_/g, ' ')}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="card p-0 overflow-hidden rounded-lg" style={{ height: 'calc(100vh - 200px)' }}>
        <GoogleMap
          mapContainerStyle={{ width: '100%', height: '100%' }}
          center={center}
          zoom={14}
          options={{ zoomControl: true, streetViewControl: false, fullscreenControl: true }}
        >
          {allMarkers.map(m => (
            <Marker
              key={m.id}
              position={{ lat: m.lat, lng: m.lng }}
              onClick={() => setSelected(m)}
            />
          ))}

          {selected && (
            <InfoWindow
              position={{ lat: selected.lat, lng: selected.lng }}
              onCloseClick={() => setSelected(null)}
            >
              <div style={{ minWidth: 160 }} className="text-sm">
                <strong>{selected.info.title}</strong>
                {selected.info.lines.map((line, i) => <div key={i} className="text-gray-600">{line}</div>)}
                <a
                  href={`https://www.google.com/maps?q=${selected.lat},${selected.lng}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1 inline-flex items-center text-blue-600 hover:underline text-xs"
                >
                  Open in Google Maps <FiExternalLink size={10} className="ml-1" />
                </a>
              </div>
            </InfoWindow>
          )}
        </GoogleMap>
      </div>
    </div>
  );
}
