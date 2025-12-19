export const sampleGeoJSON = {
  type: "FeatureCollection",
  features: [
    {
      type: "Feature",
      properties: {
        name: "Sample Location",
        description: "This is a sample GeoJSON feature"
      },
      geometry: {
        type: "Point",
        coordinates: [-73.9667, 40.7800]
      }
    }
    // Add more features as needed
  ]
};