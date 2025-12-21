import React, { useEffect, useState, useRef, useMemo } from 'react';
import * as d3 from 'd3';
import './MapComponent.css';

const API_BASE = "http://localhost:5000/api";

const MapComponent = () => {
  const svgRef = useRef();
  const gRef = useRef();

  const [geoData, setGeoData] = useState(null);
  const [userData, setUserData] = useState([]);
  const [dataConfig, setDataConfig] = useState({ idKey: "geo-id", valueKey: "value" });
  const [aggregation, setAggregation] = useState(0);

  const [tool, setTool] = useState('pan');
  const [shapes, setShapes] = useState([]);
  const [currentShape, setCurrentShape] = useState(null);
  const [capturedIds, setCapturedIds] = useState(new Set());

  const width = 960;
  const height = 600;

  // Use a flexible projection
  const projection = useMemo(() => d3.geoMercator(), []);
  const pathGenerator = useMemo(() => d3.geoPath().projection(projection), [projection]);

  const zoomBehavior = useMemo(() => d3.zoom()
    .scaleExtent([1, 20])
    .on("zoom", (e) => d3.select(gRef.current).attr("transform", e.transform)), []);

  // --- AUTO-FIT FUNCTION (Crucial for visibility) ---
  const fitMap = (data) => {
    if (!data || !data.features.length) return;
    // This command automatically scales and centers the map to fit your screen
    projection.fitSize([width, height], data);
    // Reset any existing zoom
    d3.select(svgRef.current).call(zoomBehavior.transform, d3.zoomIdentity);
  };
  const handleLocalFileUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const jsonData = JSON.parse(event.target.result);
        const dataArray = Array.isArray(jsonData) ? jsonData : [jsonData];

        // 1. Update React State
        setUserData(dataArray);

        // 2. Automatically guess mapping keys (first two keys in JSON)
        const keys = Object.keys(dataArray[0]);
        setDataConfig({ idKey: keys[0], valueKey: keys[1] });

        // 3. Sync to Python Backend immediately
        const formatted = dataArray.map(item => ({
          "geo-id": item[keys[0]],
          "value": parseFloat(item[keys[1]]) || 0
        }));

        await fetch(`${API_BASE}/upload-data`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(formatted)
        });

        alert("Local Data Synced to Python!");
      } catch (err) {
        alert("Invalid JSON file format");
      }
    };
    reader.readAsText(file);
  };

  useEffect(() => {
    // Load Default Map
    d3.json("https://raw.githubusercontent.com/holtzy/D3-graph-gallery/master/DATA/world.geojson")
      .then(data => {
        setGeoData(data);
        fitMap(data); // Fit map immediately
        // Sync with Flask
        fetch(`${API_BASE}/upload-geojson`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data)
        });
      });
  }, []);

  // Sync scale when container changes
  useEffect(() => {
    if (geoData) fitMap(geoData);
  }, [geoData]);

  const fetchWorldBankData = async (indicator = "NY.GDP.MKTP.CD") => {
    try {
      const res = await fetch(`https://api.worldbank.org/v2/country/all/indicator/${indicator}?format=json&per_page=300&date=2022`);
      const json = await res.json();
      if (json[1]) {
        const formatted = json[1].map(item => ({
          "geo-id": item.countryiso3code,
          "value": item.value
        }));
        setUserData(formatted);
        setDataConfig({ idKey: "geo-id", valueKey: "value" });
        
        // Sync to Flask
        await fetch(`${API_BASE}/upload-data`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(formatted)
        });
      }
    } catch (e) { console.error("Sync Error", e); }
  };

  const colorScale = useMemo(() => {
    const values = userData.map(d => parseFloat(d[dataConfig.valueKey])).filter(v => !isNaN(v) && v > 0);
    if (values.length === 0) return null;
    return d3.scaleSequential(d3.interpolateBlues).domain([d3.min(values), d3.max(values)]);
  }, [userData, dataConfig]);

  const getFillColor = (feature) => {
    // Check all possible ID locations in GeoJSON
    const geoId = feature.id || feature.properties?.ISO_A3 || feature.properties?.name;
    
    if (capturedIds.has(geoId)) return "#f39c12"; // Shape selection highlight

    const record = userData.find(d => String(d[dataConfig.idKey]).toUpperCase() === String(geoId).toUpperCase());
    
    if (record && colorScale) {
      const val = parseFloat(record[dataConfig.valueKey]);
      return !isNaN(val) ? colorScale(val) : "#cccccc";
    }
    return "#e0e0e0"; // Visible Light Grey
  };

  // --- DRAWING LOGIC ---
  const handleMouseDown = (e) => {
    if (tool === 'pan') return;
    const [x, y] = d3.pointer(e, gRef.current);
    if (tool === 'circle') setCurrentShape({ type: 'circle', cx: x, cy: y, r: 0 });
    else if (tool === 'polygon') {
      setCurrentShape(prev => prev ? { ...prev, points: [...prev.points, [x, y]] } : { type: 'polygon', points: [[x, y]] });
    }
  };

  const handleMouseMove = (e) => {
    if (tool !== 'circle' || !currentShape) return;
    const [x, y] = d3.pointer(e, gRef.current);
    const r = Math.sqrt((x - currentShape.cx)**2 + (y - currentShape.cy)**2);
    setCurrentShape({ ...currentShape, r });
  };

  const handleMouseUp = async () => {
    if (tool === 'circle' && currentShape) {
      const newShapes = [...shapes, currentShape];
      setShapes(newShapes);
      await performAggregation(currentShape);
      setCurrentShape(null);
    }
  };

  const performAggregation = async (shape) => {
    const centroids = {};
    geoData.features.forEach(f => {
      const id = f.id || f.properties?.ISO_A3 || f.properties?.name;
      centroids[id] = pathGenerator.centroid(f);
    });

    const res = await fetch(`${API_BASE}/aggregate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...shape, centroids })
    });
    const result = await res.json();
    setAggregation(result.sum);
  };

  return (
    <div className="thematic-app">
      <div className="sidebar">
        <h2>Thematic Explorer</h2>
        
        <section>
  <label>1. BACKEND DATA</label>
  <button onClick={fetchWorldBankData} className="api-btn">Sync World Bank GDP</button>
  
  {/* NEW: Upload Button */}
  <div style={{marginTop: '10px'}}>
    <label className="upload-label">📁 Upload Local JSON</label>
    <input 
      type="file" 
      accept=".json" 
      onChange={handleLocalFileUpload} 
      style={{fontSize: '11px', width: '100%'}} 
    />
  </div>

  <button onClick={() => fitMap(geoData)} className="tool-btn" style={{marginTop: '10px'}}>📍 Center Map</button>
</section>

{/* NEW: Specific Data Finder Section */}
<section>
  <label>🔍 Find Specific Code</label>
  <input 
    type="text" 
    placeholder="Enter ISO Code (e.g. USA)" 
    className="code-input"
    onChange={(e) => {
      const code = e.target.value.toUpperCase();
      // If code exists in data, highlight it
      setCapturedIds(new Set([code]));
    }}
  />
</section>

        {userData.length > 0 && (
          <section className="mapping-box">
            <label>2. Data Mapping</label>
            <div className="row">
              Geo ID: 
              <select value={dataConfig.idKey} onChange={e => setDataConfig({...dataConfig, idKey: e.target.value})}>
                {Object.keys(userData[0]).map(k => <option key={k} value={k}>{k}</option>)}
              </select>
            </div>
            <div className="row">
              Value (Number): 
              <select value={dataConfig.valueKey} onChange={e => setDataConfig({...dataConfig, valueKey: e.target.value})}>
                {Object.keys(userData[0]).map(k => <option key={k} value={k}>{k}</option>)}
              </select>
            </div>
          </section>
        )}

        <section>
          <label>3. Spatial Tools</label>
          <div className="btn-group">
            <button className={tool === 'pan' ? 'active' : ''} onClick={() => setTool('pan')}>✋ Pan</button>
            <button className={tool === 'circle' ? 'active' : ''} onClick={() => setTool('circle')}>⭕ Circle</button>
            <button className={tool === 'polygon' ? 'active' : ''} onClick={() => setTool('polygon')}>🔷 Poly</button>
          </div>
          <button className="clear-btn" onClick={() => {setShapes([]); setAggregation(0);}}>🗑️ Clear Drawings</button>
        </section>

        <section className="aggregation-results">
          <label>Python Sum Result</label>
          <div className="result-val">
             {aggregation > 1e9 ? `${(aggregation / 1e12).toFixed(2)} Trillion` : aggregation.toLocaleString()}
          </div>
        </section>
      </div>

      <div className="map-container">
        <svg ref={svgRef} viewBox={`0 0 ${width} ${height}`} 
             onMouseDown={handleMouseDown} onMouseMove={handleMouseMove} onMouseUp={handleMouseUp}
             style={{width: '100%', height: '100%'}}>
          <g ref={gRef}>
            {geoData?.features.map((f, i) => (
              <path key={i} d={pathGenerator(f)} fill={getFillColor(f)} stroke="#ffffff" strokeWidth={0.5} />
            ))}
            {shapes.map((s, i) => (
              s.type === 'circle' 
              ? <circle key={i} cx={s.cx} cy={s.cy} r={s.r} className="shape" />
              : <polygon key={i} points={s.points.map(p => p.join(",")).join(" ")} className="shape" />
            ))}
            {currentShape?.type === 'circle' && <circle cx={currentShape.cx} cy={currentShape.cy} r={currentShape.r} className="shape-preview" />}
            {currentShape?.type === 'polygon' && <polyline points={currentShape.points.map(p => p.join(",")).join(" ")} className="shape-preview" />}
          </g>
        </svg>
      </div>
    </div>
  );
};

export default MapComponent;