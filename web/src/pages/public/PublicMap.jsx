import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { GoogleMap, Marker, InfoWindow, useJsApiLoader } from '@react-google-maps/api';
import api from '../../services/api';
import { useTranslation } from 'react-i18next';
import { FiSearch, FiMapPin, FiNavigation, FiPhone, FiExternalLink } from 'react-icons/fi';

const typeIcons = {
  HOSPITAL: '🏥', POLICE_STATION: '👮', POLICE_POST: '👮', TOILET: '🚻',
  PARKING: '🅿️', GHAT: '🛕', SHELTER: '🏠', FIRE_STATION: '🚒',
  DRINKING_WATER: '💧', HELP_CENTRE: '❓', CONTROL_ROOM: '📡', MEDICAL_CENTRE: '⚕️',
};

const FACILITY_TYPES = Object.keys(typeIcons);

export default function PublicMap() {
  const { t, i18n } = useTranslation();
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [userLocation, setUserLocation] = useState(null);
  const [selectedFacility, setSelectedFacility] = useState(null);
  const [map, setMap] = useState(null);

  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';

  const { isLoaded } = useJsApiLoader({
    googleMapsApiKey: apiKey,
    libraries: ['places'],
  });

  useEffect(() => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => setUserLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        () => setUserLocation({ lat: 21.1458, lng: 79.0882 })
      );
    } else {
      setUserLocation({ lat: 21.1458, lng: 79.0882 });
    }
  }, []);

  const { data: facilities } = useQuery({
    queryKey: ['publicFacilities', typeFilter],
    queryFn: () => api.get('/masters/public/facilities-map', { params: { type: typeFilter } }).then(res => res.data.data).catch(() => []),
    enabled: !!userLocation,
  });

  const filteredFacilities = (facilities || []).filter(f =>
    !search || f.name.toLowerCase().includes(search.toLowerCase()) || f.type.toLowerCase().includes(search.toLowerCase())
  );

  const onMapLoad = useCallback((m) => setMap(m), []);

  const toggleLanguage = () => {
    const newLang = i18n.language === 'en' ? 'hi' : 'en';
    i18n.changeLanguage(newLang);
    localStorage.setItem('language', newLang);
  };

  const openInMaps = (lat, lng) => {
    window.open(`https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`, '_blank');
  };

  // Fallback if no API key
  if (!apiKey) {
    return (
      <div className="min-h-screen bg-gray-50">
        <div className="bg-primary-800 text-white p-4">
          <div className="max-w-4xl mx-auto flex items-center justify-between">
            <div className="flex items-center">
              <div className="w-10 h-10 bg-saffron-700 rounded-lg flex items-center justify-center mr-3">
                <span className="text-white font-bold">MS</span>
              </div>
              <h1 className="font-bold text-lg">{t('smartMap')}</h1>
            </div>
            <button onClick={toggleLanguage} className="text-sm bg-primary-700 px-3 py-1 rounded">
              {i18n.language === 'en' ? 'हिन्दी' : 'English'}
            </button>
          </div>
        </div>
        <div className="max-w-4xl mx-auto p-4">
          <div className="flex space-x-2 mb-4">
            <div className="relative flex-1">
              <FiSearch className="absolute left-3 top-3 text-gray-400" />
              <input type="text" className="input pl-10" placeholder="Search facilities..." value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <select className="input w-auto" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} aria-label="All Types">
              <option value="">All Types</option>
              {FACILITY_TYPES.map(t => <option key={t} value={t}>{typeIcons[t]} {t.replace(/_/g, ' ')}</option>)}
            </select>
          </div>
          <div className="card text-center py-12">
            <FiMapPin size={40} className="mx-auto mb-3 text-gray-300" />
            <p className="text-gray-500 mb-2">Set <code className="bg-gray-100 text-gray-800 px-1 rounded">VITE_GOOGLE_MAPS_API_KEY</code> in <code className="bg-gray-100 text-gray-800 px-1 rounded">web/.env</code></p>
          </div>
          <div className="mt-4">
            <h3 className="font-semibold text-gray-800 mb-2">{t('nearbyFacilities')} ({filteredFacilities.length})</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {filteredFacilities.slice(0, 20).map(f => (
                <div key={f.id} className="card p-3 flex items-center">
                  <span className="text-2xl mr-3">{typeIcons[f.type] || '📍'}</span>
                  <div className="flex-1">
                    <p className="font-medium text-sm">{f.name}</p>
                    <p className="text-xs text-gray-500">{f.type?.replace(/_/g, ' ')}</p>
                  </div>
                  <button onClick={() => openInMaps(f.coordinates[1], f.coordinates[0])} aria-label={`Get directions to ${f.name || 'this facility'}`} className="text-primary-600 hover:text-primary-800">
                    <FiNavigation size={20} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!isLoaded || !userLocation) {
    return <div className="min-h-screen flex items-center justify-center"><div className="animate-spin h-8 w-8 border-2 border-primary-600 rounded-full border-t-transparent" /></div>;
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="bg-primary-800 text-white p-4">
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <div className="flex items-center">
            <div className="w-10 h-10 bg-saffron-700 rounded-lg flex items-center justify-center mr-3">
              <span className="text-white font-bold">MS</span>
            </div>
            <h1 className="font-bold text-lg">{t('smartMap')}</h1>
          </div>
          <button onClick={toggleLanguage} className="text-sm bg-primary-700 px-3 py-1 rounded">
            {i18n.language === 'en' ? 'हिन्दी' : 'English'}
          </button>
        </div>
      </div>

      <div className="max-w-4xl mx-auto p-4">
        {/* Search and Filter */}
        <div className="flex space-x-2 mb-4">
          <div className="relative flex-1">
            <FiSearch className="absolute left-3 top-3 text-gray-400" />
            <input type="text" className="input pl-10" placeholder="Search facilities..." value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <select className="input w-auto" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} aria-label="All Types">
            <option value="">All Types</option>
            {FACILITY_TYPES.map(t => <option key={t} value={t}>{typeIcons[t]} {t.replace(/_/g, ' ')}</option>)}
          </select>
        </div>

        {/* Map */}
        <div className="card p-0 overflow-hidden rounded-lg" style={{ height: '500px' }}>
          <GoogleMap
            mapContainerStyle={{ width: '100%', height: '100%' }}
            center={userLocation}
            zoom={14}
            onLoad={onMapLoad}
            options={{ disableDefaultUI: false, zoomControl: true, streetViewControl: false }}
          >
            {/* User location marker */}
            <Marker position={userLocation} icon={{ path: 'M 0,0 C -2,-20 -10,-22 -10,-30 A 10,10 0 1,1 10,-30 C 10,-22 2,-20 0,0 z', fillColor: '#4285F4', fillOpacity: 1, strokeWeight: 1, strokeColor: '#fff', scale: 1 }} />

            {filteredFacilities.map(f => (
              <Marker
                key={f.id}
                position={{ lat: f.coordinates[1], lng: f.coordinates[0] }}
                label={{ text: typeIcons[f.type] || '📍', color: '#000', fontSize: '18px' }}
                onClick={() => setSelectedFacility(f)}
              />
            ))}

            {selectedFacility && (
              <InfoWindow
                position={{ lat: selectedFacility.coordinates[1], lng: selectedFacility.coordinates[0] }}
                onCloseClick={() => setSelectedFacility(null)}
              >
                <div className="text-sm p-1" style={{ minWidth: 160 }}>
                  <strong>{typeIcons[selectedFacility.type]} {selectedFacility.name}</strong><br />
                  <span className="text-gray-500">{selectedFacility.type?.replace(/_/g, ' ')}</span>
                  {selectedFacility.contactNumber && <p className="mt-1"><FiPhone className="inline mr-1" size={12} />{selectedFacility.contactNumber}</p>}
                  <button onClick={() => openInMaps(selectedFacility.coordinates[1], selectedFacility.coordinates[0])}
                    className="mt-2 flex items-center text-blue-600 hover:underline text-xs">
                    <FiNavigation className="mr-1" size={12} /> Get Directions <FiExternalLink size={10} className="ml-1" />
                  </button>
                </div>
              </InfoWindow>
            )}
          </GoogleMap>
        </div>

        {/* Facility List */}
        <div className="mt-4">
          <h3 className="font-semibold text-gray-800 mb-2">{t('nearbyFacilities')} ({filteredFacilities.length})</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {filteredFacilities.slice(0, 10).map(f => (
              <div key={f.id} className="card p-3 flex items-center">
                <span className="text-2xl mr-3">{typeIcons[f.type] || '📍'}</span>
                <div className="flex-1">
                  <p className="font-medium text-sm">{f.name}</p>
                  <p className="text-xs text-gray-500">{f.type?.replace(/_/g, ' ')}</p>
                </div>
                <button onClick={() => openInMaps(f.coordinates[1], f.coordinates[0])} aria-label={`Get directions to ${f.name || 'this facility'}`} className="text-primary-600 hover:text-primary-800">
                  <FiNavigation size={20} />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
