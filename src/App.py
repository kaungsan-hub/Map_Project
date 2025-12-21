from flask import Flask, request, jsonify
from flask_cors import CORS
import json
from shapely.geometry import Point, Polygon

app = Flask(__name__)
CORS(app)  # This allows React to talk to Flask

# In-memory storage (In production, use a Database like PostgreSQL)
data_store = {
    "thematic_data": [],  # List of { "geo-id": "...", "value": 100 }
    "geo_json": None      # The map shapes
}

# --- 1. DATA INSERTION ---
@app.route('/api/upload-data', methods=['POST'])
def upload_data():
    content = request.json
    # data_store["thematic_data"] = content
    # For demo: just save it to memory
    data_store["thematic_data"] = content
    return jsonify({"message": "Thematic data uploaded successfully", "count": len(content)})

@app.route('/api/upload-geojson', methods=['POST'])
def upload_geojson():
    data_store["geo_json"] = request.json
    return jsonify({"message": "GeoJSON uploaded successfully"})

# --- 2. DATA RETRIEVAL ---
@app.route('/api/get-all', methods=['GET'])
def get_all():
    return jsonify({
        "thematic": data_store["thematic_data"],
        "geojson": data_store["geo_json"]
    })

# --- 3. SPATIAL QUERY (The "Circle/Poly" Logic) ---
@app.route('/api/aggregate', methods=['POST'])
def aggregate_spatial():
    """
    Receives a shape from React and returns the SUM of values inside.
    """
    query = request.json
    shape_type = query.get('type') # 'circle' or 'polygon'
    
    if not data_store["geo_json"] or not data_store["thematic_data"]:
        return jsonify({"error": "No data loaded"}), 400

    # Convert thematic data to a dictionary for fast lookup
    val_map = {str(item['geo-id']): item['value'] for item in data_store["thematic_data"]}
    
    total_sum = 0
    captured_count = 0

    # Create the search area geometry using Shapely
    if shape_type == 'circle':
        # React sends { cx, cy, r }
        center = Point(query['cx'], query['cy'])
        search_area = center.buffer(query['r']) 
    else:
        # React sends { points: [[x,y], [x,y]...] }
        search_area = Polygon(query['points'])

    # Check which GeoJSON features fall inside
    for feature in data_store["geo_json"]["features"]:
        # Get coordinates of the country (simplified to centroid)
        # Note: In a real app, you'd map SVG pixels to Lat/Long
        # For this example, we assume we are comparing SVG coordinates
        geo_id = feature.get("id") or feature["properties"].get("geo-id")
        
        # We need the centroid to check if it's inside the shape
        # In a real project, use feature['geometry'] to create a Shapely object
        # Here we assume React sends the centroid calculation result
        country_point = Point(query['centroids'][str(geo_id)])
        
        if search_area.contains(country_point):
            val = val_map.get(str(geo_id), 0)
            total_sum += val
            captured_count += 1

    return jsonify({
        "sum": total_sum,
        "count": captured_count
    })

if __name__ == '__main__':
    app.run(debug=True, port=5000)