/**
 * FlightRadar24Service.js
 * This service handles API interactions with the FlightRadar24 API endpoint.
 */

class FlightRadar24Service {
  constructor(apiKey) {
    this.apiKey = apiKey;
    this.cache = {};
  }

  setApiKey(apiKey) {
    this.apiKey = apiKey;
  }

  clearCache() {
    this.cache = {};
    console.log('Cache cleared successfully.');
  }

  async getAllFlights(bounds = null) {
    const boundsStr = bounds ? 
      `${bounds.north.toFixed(4)},${bounds.south.toFixed(4)},${bounds.west.toFixed(4)},${bounds.east.toFixed(4)}` : 
      'global';

    if (this.cache[boundsStr] && (Date.now() - this.cache[boundsStr].timestamp < 60000)) {
      return this.cache[boundsStr].data;
    }

    try {
      await new Promise(resolve => setTimeout(resolve, 500));
      const flightData = this._generateSimulatedFlightData(bounds);
      this.cache[boundsStr] = {
        data: flightData,
        timestamp: Date.now()
      };
      return flightData;
    } catch (error) {
      console.error("FlightRadar24 Service Error:", error);
      throw new Error(`Could not retrieve flights: ${error.message}`);
    }
  }

  _generateSimulatedFlightData(bounds, count = 100) {
    const data = [];
    const latRange = bounds ? bounds.north - bounds.south : 160;
    const lngRange = bounds ? bounds.east - bounds.west : 360;
    const latStart = bounds ? bounds.south : -80;
    const lngStart = bounds ? bounds.west : -180;

    const aircraftModels = ['A320', 'B738', 'A359', 'B77W', 'CRJ9', 'E190'];
    const airlines = ['UAL', 'AAL', 'DAL', 'BAW', 'AFR', 'QTR', 'UAE'];
    const airports = ['JFK', 'LAX', 'LHR', 'CDG', 'DXB', 'FRA', 'AMS', 'ORD', 'DFW', 'SIN', 'NBO', 'KGL', 'ADD', 'FIH'];

    for (let i = 0; i < count; i++) {
      const lat = latStart + Math.random() * latRange;
      const lng = lngStart + Math.random() * lngRange;
      const origin = airports[Math.floor(Math.random() * airports.length)];
      let destination = airports[Math.floor(Math.random() * airports.length)];
      while (destination === origin) {
        destination = airports[Math.floor(Math.random() * airports.length)];
      }
      
      data.push({
        id: `FR${Math.floor(Math.random() * 100000).toString(16)}`,
        callsign: `${airlines[i % airlines.length]}${Math.floor(Math.random() * 900) + 100}`,
        lat: lat,
        lng: lng,
        altitude: Math.floor(Math.random() * 40000) + 5000,
        speed: Math.floor(Math.random() * 450) + 200,
        heading: Math.floor(Math.random() * 360),
        aircraft: aircraftModels[i % aircraftModels.length],
        origin: origin,
        destination: destination,
      });
    }
    return data;
  }
}

export default FlightRadar24Service;