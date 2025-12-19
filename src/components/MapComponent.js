import React, { useEffect, useState, useRef, useMemo } from 'react';
import * as d3 from 'd3';
import './MapComponent.css';

const MapComponent = () => {
  const svgRef = useRef();
  const gRef = useRef(); 
  
  const [geoData, setGeoData] = useState(null);
  const [selectedCountryName, setSelectedCountryName] = useState("");
  const [countryInfo, setCountryInfo] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [tool, setTool] = useState('pan'); 
  const [shapes, setShapes] = useState([]); 
  const [currentShape, setCurrentShape] = useState(null); 

  const width = 800;
  const height = 500;

  // 1. D3 Setup
  const projection = useMemo(() => d3.geoMercator().scale(100).translate([width / 2, height / 2]), []);
  const pathGenerator = useMemo(() => d3.geoPath().projection(projection), [projection]);

  const zoomBehavior = useMemo(() => {
    return d3.zoom()
      .scaleExtent([1, 8])
      .on("zoom", (event) => {
        d3.select(gRef.current).attr("transform", event.transform);
      });
  }, []);

  // 2. Load Data
  useEffect(() => {
    d3.json("https://raw.githubusercontent.com/holtzy/D3-graph-gallery/master/DATA/world.geojson")
      .then(data => setGeoData(data));
  }, []);

  // 3. Tool Logic
  useEffect(() => {
    const svg = d3.select(svgRef.current);
    if (tool === 'pan') {
      svg.call(zoomBehavior);
      svg.style("cursor", "grab");
    } else {
      svg.on('.zoom', null); 
      svg.style("cursor", "crosshair");
    }
  }, [tool, zoomBehavior]);

  // 4. API Logic
  const fetchCountryInfo = async (isoCode) => {
    if (!isoCode) return;
    setIsLoading(true);
    setCountryInfo(null);
    try {
      const response = await fetch(`https://api.worldbank.org/v2/country/${isoCode}?format=json`);
      const data = await response.json();
      if (data && data[1] && data[1][0]) {
        setCountryInfo(data[1][0]);
      } else {
        setCountryInfo({ error: "No data available." });
      }
    } catch (error) {
      setCountryInfo({ error: "API Error." });
    } finally {
      setIsLoading(false);
    }
  };

  // 5. Dropdown Logic
  const handleCountrySelect = (e) => {
    const countryName = e.target.value;
    setSelectedCountryName(countryName);
    const svg = d3.select(svgRef.current);

    if (countryName === "") {
      setCountryInfo(null);
      svg.transition().duration(750).call(zoomBehavior.transform, d3.zoomIdentity);
      return;
    }

    const feature = geoData.features.find(f => f.properties.name === countryName);
    if (feature) {
      const [[x0, y0], [x1, y1]] = pathGenerator.bounds(feature);
      const k = Math.min(8, 0.9 / Math.max((x1 - x0) / width, (y1 - y0) / height));
      const x = (x0 + x1) / 2;
      const y = (y0 + y1) / 2;
      const transform = d3.zoomIdentity.translate(width / 2, height / 2).scale(k).translate(-x, -y);

      svg.transition().duration(750).call(zoomBehavior.transform, transform);
      fetchCountryInfo(feature.id);
    }
  };

  // 6. Drawing Handlers
  const getCoords = (event) => d3.pointer(event, gRef.current);

  const handleMouseDown = (e) => {
    if (tool === 'pan') return;
    const [x, y] = getCoords(e);
    if (tool === 'circle') setCurrentShape({ type: 'circle', cx: x, cy: y, r: 0 });
    else if (tool === 'polygon') {
      if (!currentShape) setCurrentShape({ type: 'polygon', points: [[x, y]] });
      else setCurrentShape(prev => ({ ...prev, points: [...prev.points, [x, y]] }));
    }
  };

  const handleMouseMove = (e) => {
    if (tool === 'pan' || !currentShape) return;
    const [x, y] = getCoords(e);
    if (tool === 'circle') {
      const dx = x - currentShape.cx;
      const dy = y - currentShape.cy;
      const radius = Math.sqrt(dx * dx + dy * dy);
      setCurrentShape(prev => ({ ...prev, r: radius }));
    }
  };

  const handleMouseUp = () => {
    if (tool === 'circle' && currentShape) {
      setShapes(prev => [...prev, currentShape]);
      setCurrentShape(null);
    }
  };

  const handleDoubleClick = () => {
    if (tool === 'polygon' && currentShape) {
      setShapes(prev => [...prev, currentShape]);
      setCurrentShape(null);
    }
  };

  if (!geoData) return <div>Loading Map...</div>;

  return (
    <div className="app-container">
      
      {/* --- SIDEBAR (Left) --- */}
      <div className="controls">
        <h3>World Explorer</h3>
        
        <label style={{fontSize: '12px', fontWeight: 'bold', color: '#666'}}>Tools</label>
        <div className="button-group">
          <button className={`tool-btn ${tool === 'pan' ? 'active' : ''}`} onClick={() => setTool('pan')}>
            ✋ Pan
          </button>
          <button className={`tool-btn ${tool === 'circle' ? 'active' : ''}`} onClick={() => setTool('circle')}>
            ⭕ Circle
          </button>
          <button className={`tool-btn ${tool === 'polygon' ? 'active' : ''}`} onClick={() => setTool('polygon')}>
            🔷 Poly
          </button>
        </div>
        
        <button className="tool-btn" onClick={() => { setShapes([]); setCurrentShape(null); }}>
          🗑️ Clear Drawings
        </button>

        <hr style={{border: '0', borderTop: '1px solid #eee', width: '100%', margin: '10px 0'}}/>

        <label style={{fontSize: '12px', fontWeight: 'bold', color: '#666'}}>Navigation</label>
        <select className="country-select" value={selectedCountryName} onChange={handleCountrySelect}>
          <option value="">-- Global View --</option>
          {[...geoData.features].sort((a,b) => a.properties.name.localeCompare(b.properties.name)).map((feature, i) => (
            <option key={i} value={feature.properties.name}>{feature.properties.name}</option>
          ))}
        </select>

        {isLoading && <div className="loading-text">Fetching Data...</div>}
        
        {!isLoading && countryInfo && !countryInfo.error && (
          <div className="info-card">
            <h4>{countryInfo.name}</h4>
            <div className="info-row"><span className="info-label">Capital:</span><span className="info-value">{countryInfo.capitalCity}</span></div>
            <div className="info-row"><span className="info-label">Region:</span><span className="info-value">{countryInfo.region.value}</span></div>
            <div className="info-row"><span className="info-label">Income:</span><span className="info-value">{countryInfo.incomeLevel.value}</span></div>
            <div className="info-row"><span className="info-label">Coordinates:</span><span className="info-value">{parseFloat(countryInfo.latitude).toFixed(2)}, {parseFloat(countryInfo.longitude).toFixed(2)}</span></div>
          </div>
        )}
      </div>

      {/* --- MAP AREA (Right) --- */}
      <div className="map-area">
        <svg 
          ref={svgRef}
          width="100%" 
          height="100%" 
          viewBox={`0 0 ${width} ${height}`}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onDoubleClick={handleDoubleClick}
        >
          <g ref={gRef} className="map-layer">
            {geoData.features.map((feature, i) => {
              const isSelected = selectedCountryName === feature.properties.name;
              return (
                <path
                  key={i}
                  d={pathGenerator(feature)}
                  fill={isSelected ? "#FF5722" : "#ececec"}
                  stroke="#999"
                  strokeWidth={0.5}
                />
              );
            })}
            {shapes.map((shape, i) => (
              shape.type === 'circle' 
                ? <circle key={i} cx={shape.cx} cy={shape.cy} r={shape.r} className="drawn-shape" />
                : <polygon key={i} points={shape.points.map(p => p.join(",")).join(" ")} className="drawn-shape" />
            ))}
            {currentShape && currentShape.type === 'circle' && (
              <circle cx={currentShape.cx} cy={currentShape.cy} r={currentShape.r} className="drawn-shape" style={{ strokeStyle: 'dashed' }}/>
            )}
            {currentShape && currentShape.type === 'polygon' && (
               <g>
                 <polyline points={currentShape.points.map(p => p.join(",")).join(" ")} className="temp-shape-line"/>
                 {currentShape.points.map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r={3} className="vertex-dot" />)}
               </g>
            )}
          </g>
        </svg>
      </div>
    </div>
  );
};

export default MapComponent;