import { useState, useEffect, useRef } from 'react';
import { FiMapPin, FiSearch, FiX, FiNavigation } from 'react-icons/fi';
import MapPickerModal from './MapPickerModal';

export default function LocationPicker({ value, onChange, label = 'Location', required = false }) {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const searchRef = useRef(null);

  const searchLocation = async (query) => {
    if (!query || query.length < 3) {
      setSearchResults([]);
      return;
    }

    setIsSearching(true);
    try {
      // Using Nominatim (OpenStreetMap) for geocoding
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&limit=5`
      );
      const data = await response.json();
      setSearchResults(data);
    } catch (error) {
      console.error('Search error:', error);
      setSearchResults([]);
    } finally {
      setIsSearching(false);
    }
  };

  const handleSelectLocation = (result) => {
    onChange({
      latitude: parseFloat(result.lat),
      longitude: parseFloat(result.lon),
      address: result.display_name,
    });
    setSearchQuery('');
    setSearchResults([]);
    setShowSearch(false);
  };

  const handleGetCurrentLocation = () => {
    if (!navigator.geolocation) {
      alert('Geolocation is not supported by your browser');
      return;
    }

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;
        
        // Reverse geocode to get address
        try {
          const response = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`
          );
          const data = await response.json();
          
          onChange({
            latitude: lat,
            longitude: lng,
            address: data.display_name || `${lat.toFixed(6)}, ${lng.toFixed(6)}`,
          });
        } catch (error) {
          onChange({
            latitude: lat,
            longitude: lng,
            address: `${lat.toFixed(6)}, ${lng.toFixed(6)}`,
          });
        }
      },
      (error) => {
        alert('Unable to get current location: ' + error.message);
      }
    );
  };

  const clearLocation = () => {
    onChange({ latitude: '', longitude: '', address: '' });
    setSearchQuery('');
    setSearchResults([]);
  };

  useEffect(() => {
    const timeoutId = setTimeout(() => {
      if (searchQuery) {
        searchLocation(searchQuery);
      }
    }, 500);

    return () => clearTimeout(timeoutId);
  }, [searchQuery]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (searchRef.current && !searchRef.current.contains(event.target)) {
        setShowSearch(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <div className="space-y-2">
      {label && (
        <label className="label">
          {label} {required && <span className="text-red-500">*</span>}
        </label>
      )}
      
      <div className="relative" ref={searchRef}>
        <div className="flex space-x-2">
          <div className="flex-1 relative">
            <input
              type="text"
              className="input pr-10"
              placeholder="Search location or click get current location"
              value={value?.address || searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setShowSearch(true);
              }}
              onFocus={() => setShowSearch(true)}
            />
            {value?.address && (
              <button
                onClick={clearLocation}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                type="button"
              >
                <FiX size={18} />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={handleGetCurrentLocation}
            className="btn-secondary flex items-center px-3"
            title="Get current location"
          >
            <FiNavigation size={18} />
          </button>
          <button
            type="button"
            onClick={() => setMapOpen(true)}
            className="btn-primary flex items-center gap-1.5 px-3 text-sm whitespace-nowrap"
            title="Open map and pin the exact location"
          >
            <FiMapPin size={16} /> Pin on Map
          </button>
        </div>

        {/* Search Results Dropdown */}
        {showSearch && searchResults.length > 0 && (
          <div className="absolute z-10 w-full mt-1 bg-white border border-gray-200 rounded-lg shadow-lg max-h-60 overflow-y-auto">
            {isSearching && (
              <div className="px-4 py-2 text-sm text-gray-500">Searching...</div>
            )}
            {!isSearching && searchResults.map((result, index) => (
              <button
                key={index}
                type="button"
                onClick={() => handleSelectLocation(result)}
                className="w-full px-4 py-3 text-left hover:bg-gray-50 border-b last:border-b-0"
              >
                <div className="flex items-start">
                  <FiMapPin className="mr-2 mt-0.5 text-gray-400 flex-shrink-0" size={16} />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-800 truncate">
                      {result.display_name}
                    </p>
                    <p className="text-xs text-gray-500 mt-0.5">
                      {parseFloat(result.lat).toFixed(6)}, {parseFloat(result.lon).toFixed(6)}
                    </p>
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Display selected coordinates */}
      {value?.latitude && value?.longitude && (
        <div className="flex items-center justify-between text-xs text-gray-500 bg-gray-50 px-3 py-2 rounded">
          <span className="flex items-center">
            <FiMapPin className="mr-1" size={14} />
            <span className="font-mono">
              {parseFloat(value.latitude).toFixed(6)}, {parseFloat(value.longitude).toFixed(6)}
            </span>
          </span>
          <a
            href={`https://www.google.com/maps?q=${value.latitude},${value.longitude}`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary-600 hover:underline ml-2 whitespace-nowrap"
          >
            View on Google Maps ↗
          </a>
        </div>
      )}

      {/* Google Map pin picker */}
      <MapPickerModal
        open={mapOpen}
        onClose={() => setMapOpen(false)}
        value={value}
        onConfirm={(loc) => onChange(loc)}
        title={`Pin ${label}`}
      />
    </div>
  );
}
