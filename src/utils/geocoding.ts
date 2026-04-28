import axios from 'axios';
import { config } from '../config/env';
import { logger } from './logger';

export interface GeocodingResult {
  displayName: string;
  region: string;
}

export async function reverseGeocode(lat: number, lng: number): Promise<GeocodingResult> {
  try {
    const url = `https://api.mapbox.com/search/geocode/v6/reverse`;
    const response = await axios.get(url, {
      params: {
        latitude: lat,
        longitude: lng,
        access_token: config.MAPBOX_SECRET_TOKEN,
        limit: 1,
      },
      timeout: 5000,
    });

    const feature = response.data.features?.[0];
    if (!feature) throw new Error('No result from Mapbox');

    const ctx = feature.properties.context ?? {};
    const region = [
      ctx.place?.name ?? '',
      ctx.region?.name ?? '',
      ctx.country?.name ?? '',
    ]
      .filter(Boolean)
      .join(', ');

    return {
      displayName: feature.properties.full_address ?? `${lat}, ${lng}`,
      region,
    };
  } catch (err) {
    logger.warn('Reverse geocoding failed, using coordinate fallback', {
      lat,
      lng,
      error: err instanceof Error ? err.message : err,
    });
    return {
      displayName: `${lat.toFixed(6)}, ${lng.toFixed(6)}`,
      region: '',
    };
  }
}
