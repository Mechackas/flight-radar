import React, { useState, useEffect, useRef } from 'react';
import { Plane, Search, Settings, X, AlertCircle, RefreshCw, MapPin } from 'lucide-react';
// Assuming the FlightRadar24Service is in a file named './services/flightRadar24Service.js'
import FlightRadar24Service from './services/flightRadar24Service';
import './App.css'; // Assuming styling is handled here

const DEFAULT_API_KEY = '019ab0da-57e7-71e1-a2d4-ef7b17e6f5e5|knyarbOMcXZFV4tXE49I9LXQBb9n7MhQyq0rsB2P2e61ab78';
const UPDATE_INTERVAL_MS = 15000; // 15 seconds

/**
 * Renders the main Flight Radar application.
 * Manages state for flights, map view, settings, and data fetching.
 */
const FlightRadar = () => {
  // --- State Initialization ---
  const [flights, setFlights] = useState([]);
  const [selectedFlight, setSelectedFlight] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [showSettings, setShowSettings] = useState(false);
  
  // Persisted Settings State
  const [apiKey, setApiKey] = useState(localStorage.getItem('fr24_api_key') || DEFAULT_API_KEY);
  const [orgName, setOrgName] = useState(localStorage.getItem('org_name') || 'Nameapp');
  const [useMockData, setUseMockData] = useState(false); // Start with real data unless explicitly mocked
  
  // Status State
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [lastUpdate, setLastUpdate] = useState(null);
  
  // Map State - Centered on DRC/East Africa (initial values)
  const [mapCenter, setMapCenter] = useState({ 
    lat: parseFloat(localStorage.getItem('map_lat')) || -2.5,
    lng: parseFloat(localStorage.getItem('map_lng')) || 23.5 
  });
  const [mapZoom, setMapZoom] = useState(parseFloat(localStorage.getItem('map_zoom')) || 5.5);
  
  // --- Refs for Imperative Handles (DOM and Leaflet) ---
  const mapRef = useRef(null);
  const leafletMapRef = useRef(null); // Stores the L.Map object
  const markersRef = useRef({}); // Stores L.Marker objects keyed by flight ID
  
  // Service Ref to ensure API key updates
  const serviceRef = useRef(new FlightRadar24Service(apiKey));

  // Update service ref's API key if the local state changes (e.g., after saving settings)
  useEffect(() => {
    serviceRef.current.setApiKey(apiKey);
  }, [apiKey]);


  // --- Helper Functions ---

  // Mock data generator (Fallback/Testing)
  const generateMockFlights = (count = 50) => {
    const aircraftTypes = ['B738', 'A320', 'B77W', 'A359', 'B789'];
    const origins = ['JFK', 'LAX', 'LHR', 'CDG', 'DXB'];
    const destinations = ['ORD', 'DFW', 'FRA', 'AMS', 'SIN'];

    return Array.from({ length: count }, (_, i) => ({
      id: `FL${1000 + i}`,
      callsign: `${['UAL', 'AAL', 'DAL', 'BAW', 'AFR'][i % 5]}${Math.floor(Math.random() * 9000) + 1000}`,
      lat: mapCenter.lat + (Math.random() - 0.5) * 40, // Mock near current map center
      lng: mapCenter.lng + (Math.random() - 0.5) * 50, // Mock near current map center
      altitude: Math.floor(Math.random() * 40000) + 5000,
      speed: Math.floor(Math.random() * 400) + 200,
      heading: Math.floor(Math.random() * 360),
      aircraft: aircraftTypes[i % 5],
      origin: origins[i % 5],
      destination: destinations[i % 5],
    }));
  };

  /**
   * Fetches real flight data from the service based on the current map center.
   */
  const fetchFlights = async () => {
    if (useMockData) {
      setFlights(generateMockFlights());
      setLastUpdate(new Date());
      setError(null);
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      console.log('Fetching flights from FlightRadar24...');
      
      let flightData;
      // Define a reasonable bounding box based on the current center
      const bounds = {
        north: mapCenter.lat + 20,
        south: mapCenter.lat - 20,
        east: mapCenter.lng + 25,
        west: mapCenter.lng - 25,
      };
      
      try {
        flightData = await serviceRef.current.getAllFlights(bounds);
      } catch (boundError) {
        console.warn('Bounded request failed, trying global or fallback:', boundError);
        // Fallback to a global request if bounded fails (if the service supports it)
        // Note: The original logic tried global but may lead to too much data/rate limits.
        // Keeping the original intent to retry:
        flightData = await serviceRef.current.getAllFlights(null); 
      }
      
      setFlights(flightData);
      setLastUpdate(new Date());
      setError(null);
      console.log(`✅ Successfully loaded ${flightData.length} flights`);

    } catch (err) {
      console.error('❌ Failed to fetch flights:', err);
      setError(`Failed to fetch: ${err.message}. ${flights.length === 0 ? 'Loading mock data.' : 'Displaying old data.'}`);
      
      // Load mock data only if there's no data currently
      if (flights.length === 0) {
        setFlights(generateMockFlights(20)); // fewer mock flights on error
      }
    } finally {
      setIsLoading(false);
    }
  };

  /**
   * Saves settings to localStorage and updates the service API key.
   */
  const saveSettings = () => {
    localStorage.setItem('org_name', orgName);
    localStorage.setItem('fr24_api_key', apiKey);
    localStorage.setItem('map_lat', mapCenter.lat);
    localStorage.setItem('map_lng', mapCenter.lng);
    localStorage.setItem('map_zoom', mapZoom);
    
    // The useEffect hook already handles serviceRef.current.setApiKey(apiKey);
    setShowSettings(false);
    
    // Refresh data with new settings if not using mock data
    if (!useMockData) {
      fetchFlights();
    }
  };

  /**
   * Centers the map on a preset location.
   */
  const focusLocation = (lat, lng, zoom) => {
    setMapCenter({ lat, lng });
    setMapZoom(zoom);
    if (leafletMapRef.current) {
      leafletMapRef.current.setView([lat, lng], zoom);
    }
  };

  // --- Effect 1: Leaflet Map Initialization (Mount Only) ---
  useEffect(() => {
    if (!mapRef.current || leafletMapRef.current) return;

    // Dynamically load Leaflet CSS
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
    document.head.appendChild(link);

    // Dynamically load Leaflet JS and initialize the map
    const script = document.createElement('script');
    script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
    script.onload = () => {
      const L = window.L;
      
      const map = L.map(mapRef.current, {
        zoomControl: true,
        attributionControl: true,
      }).setView([mapCenter.lat, mapCenter.lng], mapZoom);

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© | Data from FlightRadar24',
        maxZoom: 19,
      }).addTo(map);

      leafletMapRef.current = map;

      // Event listener to sync map view with React state
      map.on('moveend', () => {
        const center = map.getCenter();
        setMapCenter({ lat: center.lat, lng: center.lng });
        setMapZoom(map.getZoom());
      });
    };
    document.head.appendChild(script);

    // Cleanup function
    return () => {
      if (leafletMapRef.current) {
        leafletMapRef.current.remove();
        leafletMapRef.current = null;
      }
    };
  }, []);

  // --- Effect 2: Update Flight Markers (Runs on flight or selection change) ---
  useEffect(() => {
    if (!leafletMapRef.current || !window.L) return;

    const L = window.L;
    const map = leafletMapRef.current;
    
    // Remove markers that are no longer in the flights array
    Object.keys(markersRef.current).forEach(flightId => {
      if (!flights.find(f => f.id === flightId)) {
        markersRef.current[flightId].remove();
        delete markersRef.current[flightId];
      }
    });

    flights.forEach(flight => {
      if (!flight.lat || !flight.lng) return;

      const isSelected = selectedFlight?.id === flight.id;
      const planeSize = isSelected ? 40 : 32;
      const planeColor = isSelected ? '#3b82f6' : '#10b981';
      
      // Reuse existing marker if possible (for performance, although map.remove() above handles most cleanup)
      let marker = markersRef.current[flight.id];

      // Custom icon definition
      const planeIcon = L.divIcon({
        className: 'plane-marker',
        html: `
          <div style="
            transform: rotate(${flight.heading}deg);
            width: ${planeSize}px;
            height: ${planeSize}px;
            display: flex;
            align-items: center;
            justify-content: center;
            filter: drop-shadow(0 2px 4px rgba(0,0,0,0.3));
          ">
            <svg width="${planeSize}" height="${planeSize}" viewBox="0 0 24 24" fill="${planeColor}">
              <path d="M12 2L10 12L6 12L6 16L10 16L10 12L14 12L14 16L18 16L18 12L14 12L12 2Z" 
                    stroke="#1a1d29" stroke-width="0.5"/>
            </svg>
          </div>
        `,
        iconSize: [planeSize, planeSize],
        iconAnchor: [planeSize / 2, planeSize / 2],
      });

      if (marker) {
        // Update position, icon, and popup if marker exists (re-renders only changed markers)
        marker.setLatLng([flight.lat, flight.lng]);
        marker.setIcon(planeIcon);
      } else {
        // Create new marker
        marker = L.marker([flight.lat, flight.lng], { icon: planeIcon })
          .addTo(map)
          .bindPopup(`
            <div style="font-family: sans-serif; min-width: 150px;">
              <strong style="font-size: 14px;">${flight.callsign}</strong><br/>
              <span style="font-size: 12px; color: #666;">
                ${flight.origin} → ${flight.destination}<br/>
                Alt: ${flight.altitude?.toLocaleString() || 'N/A'} ft<br/>
                Speed: ${flight.speed} kts
              </span>
            </div>
          `);

        marker.on('click', () => setSelectedFlight(flight));
        markersRef.current[flight.id] = marker;
      }
    });
  }, [flights, selectedFlight]);

  // --- Effect 3: Initial Load (Fetch data on mount) ---
  useEffect(() => {
    // Wait for the map to initialize before fetching data
    if (leafletMapRef.current) {
      fetchFlights();
    }
  }, [mapCenter, useMockData]); // Depend on mapCenter to auto-fetch when map center changes (from a preset)

  // --- Effect 4: Auto-refresh Interval ---
  useEffect(() => {
    const interval = setInterval(() => {
      if (useMockData) {
        // Simulate movement for mock data
        setFlights(prev => prev.map(flight => ({
          ...flight,
          lat: flight.lat + (Math.random() - 0.5) * 0.1, // Smaller movements
          lng: flight.lng + (Math.random() - 0.5) * 0.1,
          altitude: Math.max(5000, Math.min(45000, flight.altitude + (Math.random() - 0.5) * 200)),
          speed: Math.max(200, Math.min(600, flight.speed + (Math.random() - 0.5) * 10)),
          heading: (flight.heading + Math.floor(Math.random() * 10) - 5 + 360) % 360, // slight heading change
        })));
        setLastUpdate(new Date());
      } else {
        fetchFlights();
      }
    }, UPDATE_INTERVAL_MS);

    return () => clearInterval(interval);
  }, [useMockData, fetchFlights]); // use fetchFlights in dependency array because it's redefined

  // --- Derived State ---
  const filteredFlights = flights.filter(f => 
    f.callsign?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    f.origin?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    f.destination?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    f.aircraft?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // --- Render ---

  return (
    <div className="app-container">
      {/* Header */}
      <div className="header">
        <div className="header-left">
          <div className="logo">
            <Plane className="logo-icon" />
          </div>
          <div>
            <h1 className="title">{orgName}</h1>
            <p className="subtitle">Flight Tracking System</p>
          </div>
        </div>
        <div className="header-right">
          {useMockData ? (
            <div className="mock-badge">
              <AlertCircle className="icon-small" />
              <span>Mock Data</span>
            </div>
          ) : (
            <div className="live-badge">
              <div className="pulse-dot"></div>
              <span>Live (FR24 API)</span>
            </div>
          )}
          <div className="status">
            <span className="status-label">Tracking:</span>
            <span className="status-value">{flights.length} flights</span>
          </div>
          {lastUpdate && (
            <div className="last-update">
              Updated: {lastUpdate.toLocaleTimeString()}
            </div>
          )}
          <button onClick={fetchFlights} className="icon-button" disabled={isLoading}>
            <RefreshCw className={`icon ${isLoading ? 'spinning' : ''}`} />
          </button>
          <button onClick={() => setShowSettings(!showSettings)} className="icon-button">
            <Settings className="icon" />
          </button>
        </div>
      </div>

      {/* Error Banner */}
      {error && (
        <div className="error-banner">
          <AlertCircle className="icon" />
          <span>{error}</span>
        </div>
      )}

      {/* Main Content Area */}
      <div className="main-content">
        {/* Sidebar (List) */}
        <div className="sidebar">
          <div className="search-container">
            <div className="search-wrapper">
              <Search className="search-icon" />
              <input
                type="text"
                placeholder="Search flights, airports..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="search-input"
              />
            </div>
          </div>

          <div className="location-buttons">
            <button className="location-btn" onClick={() => focusLocation(-2.5, 23.5, 5.5)}>
              <MapPin className="icon-small" /> DRC
            </button>
            <button className="location-btn" onClick={() => focusLocation(-1.286, 36.817, 6)}>
              <MapPin className="icon-small" /> Kenya
            </button>
            <button className="location-btn" onClick={() => focusLocation(-6.792, 39.208, 6)}>
              <MapPin className="icon-small" /> Tanzania
            </button>
            <button className="location-btn" onClick={() => focusLocation(0, 0, 2.5)}>
              <MapPin className="icon-small" /> World
            </button>
          </div>

          <div className="flight-list">
            {filteredFlights.map(flight => (
              <div
                key={flight.id}
                onClick={() => {
                  setSelectedFlight(flight);
                  // Zoom to the flight location when selected
                  if (leafletMapRef.current) {
                    leafletMapRef.current.setView([flight.lat, flight.lng], 8);
                  }
                }}
                className={`flight-item ${selectedFlight?.id === flight.id ? 'selected' : ''}`}
              >
                <div className="flight-header">
                  <span className="flight-callsign">{flight.callsign}</span>
                  <span className="flight-aircraft">{flight.aircraft}</span>
                </div>
                <div className="flight-details">
                  <div className="flight-route">
                    <span>{flight.origin} → {flight.destination}</span>
                    <span>{flight.speed} kts</span>
                  </div>
                  <div className="flight-alt">Alt: {flight.altitude?.toLocaleString() || 'N/A'} ft</div>
                </div>
              </div>
            ))}
            {filteredFlights.length === 0 && <div className="no-results">No flights found matching "{searchQuery}"</div>}
          </div>
        </div>

        {/* Map Container */}
        <div className="map-container">
          <div ref={mapRef} className="leaflet-map" />

          {/* Details Panel */}
          {selectedFlight && (
            <div className="details-panel">
              <div className="panel-header">
                <h3 className="panel-title">{selectedFlight.callsign}</h3>
                <button onClick={() => setSelectedFlight(null)} className="close-button">
                  <X className="icon" />
                </button>
              </div>
              
              <div className="panel-content">
                <div className="detail-row">
                  <span className="detail-label">Aircraft:</span>
                  <span className="detail-value">{selectedFlight.aircraft}</span>
                </div>
                <div className="detail-row">
                  <span className="detail-label">Route:</span>
                  <span className="detail-value">{selectedFlight.origin} → {selectedFlight.destination}</span>
                </div>
                <div className="detail-row">
                  <span className="detail-label">Altitude:</span>
                  <span className="detail-value">{selectedFlight.altitude?.toLocaleString() || 'N/A'} ft</span>
                </div>
                <div className="detail-row">
                  <span className="detail-label">Speed:</span>
                  <span className="detail-value">{selectedFlight.speed} kts</span>
                </div>
                <div className="detail-row">
                  <span className="detail-label">Heading:</span>
                  <span className="detail-value">{selectedFlight.heading}°</span>
                </div>
                <div className="detail-row">
                  <span className="detail-label">Position:</span>
                  <span className="detail-value detail-position">
                    {selectedFlight.lat.toFixed(4)}°, {selectedFlight.lng.toFixed(4)}°
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Settings Panel */}
          {showSettings && (
            <div className="settings-panel">
              <div className="panel-header">
                <h3 className="panel-title">Settings</h3>
                <button onClick={() => setShowSettings(false)} className="close-button">
                  <X className="icon" />
                </button>
              </div>
              
              <div className="panel-content">
                <div className="form-group">
                  <label className="form-label">Organization Name</label>
                  <input
                    type="text"
                    value={orgName}
                    onChange={(e) => setOrgName(e.target.value)}
                    className="form-input"
                    placeholder="Your organization name"
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">FlightRadar24 API Token</label>
                  <textarea
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    className="form-input"
                    placeholder="Paste your FR24 API token"
                    rows="3"
                    style={{ fontFamily: 'monospace', fontSize: '0.7rem', resize: 'vertical' }}
                  />
                  <p className="form-hint">
                    {apiKey === DEFAULT_API_KEY ? '⚠️ Using default token. Replace with your own for stable access.' : '✅ API token configured.'}
                  </p>
                </div>

                <div className="info-box">
                  <AlertCircle className="icon-small" />
                  <div>
                    <p className="info-title">FlightRadar24 API</p>
                    <p className="info-text">
                      Data is updated every 15 seconds. Ensure your API token has the necessary permissions.
                    </p>
                  </div>
                </div>
                
                <div className="form-group">
                  <label className="form-label">Data Source</label>
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <button 
                      onClick={() => {
                        setUseMockData(false);
                        setError(null);
                        fetchFlights();
                      }}
                      className={`toggle-btn ${!useMockData ? 'active' : ''}`}
                    >
                      Live Data
                    </button>
                    <button 
                      onClick={() => {
                        setUseMockData(true);
                        setFlights(generateMockFlights());
                        setError(null);
                      }}
                      className={`toggle-btn ${useMockData ? 'active' : ''}`}
                    >
                      Mock Data
                    </button>
                  </div>
                  <button 
                    onClick={() => {
                      // Note: Assuming clearCache is implemented in FlightRadar24Service
                      serviceRef.current.clearCache?.(); 
                      fetchFlights();
                    }}
                    className="reset-btn"
                  >
                    Clear Cache & Refresh
                  </button>
                </div>
                
                <button onClick={saveSettings} className="save-button">
                  Save Settings
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default FlightRadar;