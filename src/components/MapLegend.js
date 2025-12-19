import React from 'react';
import * as d3 from 'd3';
import './MapLegend.css';

const MapLegend = ({ colorScale }) => {
  // Generate a range of numbers to represent the scale
  // Assuming the domain is 0 to 100 for this example
  const domain = colorScale.domain();
  const rangeStart = domain[0];
  const rangeEnd = domain[1];
  
  // Create 5 steps for the legend
  const steps = 5;
  const values = Array.from({ length: steps }, (_, i) => 
    rangeStart + (i * (rangeEnd - rangeStart)) / (steps - 1)
  );

  return (
    <div className="map-legend">
      <h4>Density Scale</h4>
      <div className="legend-gradient-container">
        {values.map((value, index) => (
          <div key={index} className="legend-step">
            <div 
              className="legend-color-box" 
              style={{ backgroundColor: colorScale(value) }}
            ></div>
            <span className="legend-label">{Math.round(value)}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

export default MapLegend;