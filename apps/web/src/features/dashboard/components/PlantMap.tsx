import { useState } from 'react';
import { APIProvider, AdvancedMarker, InfoWindow, Map } from '@vis.gl/react-google-maps';
import type { PlantMarkerDto } from '@ims/shared';
import { EmptyState } from '../../../components/ui/EmptyState';

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) ?? '';
const MAPS_MAP_ID = (import.meta.env.VITE_GOOGLE_MAPS_MAP_ID as string | undefined) ?? '';

export function PlantMap({ plants }: { plants: PlantMarkerDto[] }) {
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const selected = plants.find((p) => p.id === selectedId) ?? null;
  const located = plants.filter((p) => p.latitude !== null && p.longitude !== null);

  if (plants.length === 0) {
    return (
      <div className="plant-fallback">
        <EmptyState
          title="No active divisions"
          description="Add divisions in Setup to display plant locations."
        />
      </div>
    );
  }

  if (!MAPS_API_KEY || located.length === 0) {
    return (
      <div className="plant-fallback">
        <p className="plant-fallback-note">
          Set <code>VITE_GOOGLE_MAPS_API_KEY</code> in <code>apps/web/.env</code> to load interactive
          Google Maps (<code>region=IN</code>). Showing active units below.
        </p>
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col">Code</th>
              <th scope="col">Unit / Division</th>
              <th scope="col" className="table-col-center">
                Published
              </th>
              <th scope="col" className="table-col-center">
                Under Review
              </th>
            </tr>
          </thead>
          <tbody>
            {plants.map((plant) => (
              <tr key={plant.id}>
                <td className="mono">{plant.code}</td>
                <td>{plant.name}</td>
                <td className="tabular table-col-center">{plant.publishedCount}</td>
                <td className="tabular table-col-center">{plant.underReviewCount}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <div className="plant-map-canvas">
      <APIProvider apiKey={MAPS_API_KEY} region="IN">
        <Map
          defaultCenter={{ lat: 23.5, lng: 78.5 }}
          defaultZoom={5}
          mapId={MAPS_MAP_ID || undefined}
          gestureHandling="cooperative"
        >
          {located.map((plant) => (
            <AdvancedMarker
              key={plant.id}
              position={{ lat: plant.latitude as number, lng: plant.longitude as number }}
              title={`${plant.code} — ${plant.name}`}
              onClick={() => setSelectedId(plant.id)}
            />
          ))}
          {selected && selected.latitude !== null && selected.longitude !== null ? (
            <InfoWindow
              position={{ lat: selected.latitude, lng: selected.longitude }}
              onCloseClick={() => setSelectedId(null)}
            >
              <div>
                <strong>
                  {selected.code} — {selected.name}
                </strong>
                <div>Published: {selected.publishedCount}</div>
                <div>Under Review: {selected.underReviewCount}</div>
              </div>
            </InfoWindow>
          ) : null}
        </Map>
      </APIProvider>
    </div>
  );
}
