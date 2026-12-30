/* =========================================================================================================== */
/* ============================================ Actions commandes ============================================ */
/* =========================================================================================================== */
// Manage items visibility
function visibility_checkbox_action(item) {
    if(item.checked) {
        document.getElementById(item.value).style.visibility = 'visible';
        if(item.id =="chkbx_elevation") {
            document.getElementById(item.value).style.zIndex = 3;
        }
    } else {
        document.getElementById(item.value).style.visibility = 'hidden';
        if(item.id =="chkbx_elevation") {
            document.getElementById(item.value).style.zIndex = -3;
        }
    }
}

// Manage draggable items
var drag_offset_X;
var drag_offset_Y;

// Multi-track support
var flights = [];                       // array of Flight objects
var track_colors = ['red','blue','green','orange','purple','black','yellow','cyan'];
var default_track_weight = 3;           // line thickness for unselected tracks
var selected_track_weight = 6;          // thickness for the active/selected track
var autorize_map_mousemove = true;      // used for mouse interaction toggle
var map_events_created = false;         // used to create map events only once

// overlay control data for tracks
var overlays = {};                      // name -> polyline map
var layerControl = null;               // keep reference to layer control

function dragstart(elem) {
    evt = window.event;
    drag_offset_X = elem.offsetLeft - evt.x;
    drag_offset_Y = elem.offsetTop - evt.y;
    elem.style.bottom = 'unset';
}
function dragend(elem) {
    evt = window.event;
    let pos_x = evt.x + drag_offset_X;
    let pos_y = evt.y + drag_offset_Y;
    elem.style.left = pos_x + 'px';
    elem.style.top = pos_y + 'px';
}

// Keyboard commands
function key_commands(k) {
    if(k.key.toLowerCase() == 'p') {
        play_cmd();
    } else if(k.key.toLowerCase() == 'v') {
        document.getElementById("control_buttons").style.visibility='visible';
        document.getElementById("control_buttons").style.zIndex = 3;
        document.getElementById("chkbx_control_buttons").checked = true;
    }
}

// Display IGC comments
function comment_cmd() {
    let comment_visibility = document.getElementById("comment").style.visibility;
    if (comment_visibility == "hidden") {
        document.getElementById("comment").style.visibility = "visible";
        document.getElementById("comment_text").focus();
        document.getElementById("comment_text").select();
    } else {
        document.getElementById("comment").style.visibility = "hidden";
    }
}

// Save IGC file with comments
function save_cmd() {
    function sauvegarderFichier() {
        if(active_flight.file_format == 'gpx') {
            active_flight.convert_gpx_to_igc();
            active_flight.add_terrain_elevation_to_file_content();
            active_flight.add_comment_to_file_content(document.getElementById("comment_text").value);
        }
        const content = active_flight.file_content;
        const nomFichier = active_flight.file_name;

        const blob = new Blob([content], { type: "text/plain" });
        const url = URL.createObjectURL(blob);

        const lien = document.createElement("a");
        lien.href = url;
        lien.download = nomFichier;
        document.body.appendChild(lien);
        lien.click();
        document.body.removeChild(lien);

        URL.revokeObjectURL(url);  // Clean memory

        // Send IGC content to parent page if in an iframe
        function iframe_message(content, flight) {
            // i-frame detection to adapt UI when embedded in another page (e.g. for sharing on a blog or forum)
            if (window.self !== window.top) {
                console.log("I am in an iframe!");

                var new_flight_data = {};
                new_flight_data = flight.flight_info;
                new_flight_data.file_name = flight.file_name;
                new_flight_data.site = flight.site;
                new_flight_data.monitor = flight.monitor;
                new_flight_data.comment = flight.comment;

                window.parent.postMessage({
                    type: 'IGC_READY',
                    payload: blob,
                    metadata: new_flight_data
                }, '*');
            } else {
                console.log("I am opened directly.");
            }
        }
        iframe_message(content, active_flight);
    }
    sauvegarderFichier();
}

/* =========================================================================================================== */
/* =========================================== Auto play functions =========================================== */
/* =========================================================================================================== */
var play_index = 0;
var auto_play_timer = 0;
var play_time_period;
var max_nb_points = 0;

function play_cmd() {
    let paragliding_stats = active_flight.paragliding_info;
    if (typeof paragliding_stats !== 'undefined') {
        try {
            max_nb_points = paragliding_stats.length();
        } catch {
            max_nb_points = active_flight.flight_info.number_of_point;
        }
        if(auto_play_timer == 0) {
            document.getElementById("play_picture").innerText="⏸️";
            play();
        } else {
            document.getElementById("play_picture").innerText="▶️";
            stop();
        }
    }
}

function speed_cmd() {
    let paragliding_stats = active_flight.paragliding_info;
    if ( (typeof paragliding_stats !== 'undefined') && (auto_play_timer != 0) ) {
        play_time_period /= 2;
        clearInterval(auto_play_timer);
        auto_play_timer = setInterval(play_period, play_time_period);
    }
}

function play() {
    let paragliding_stats = active_flight.paragliding_info;
    play_time_period = paragliding_stats[1].timestamp - paragliding_stats[0].timestamp;
    auto_play_timer = setInterval(play_period, play_time_period);
}

function play_period() {
    play_index++;
    if(play_index >= max_nb_points) {
        play_cmd();
    } else {
        update_position(play_index);
    }
}

function stop() {
    clearInterval(auto_play_timer);
    auto_play_timer = 0;
}

/* =========================================================================================================== */
/* ============================================ Dynamic functions ============================================ */
/* =========================================================================================================== */
function closest_point(lat, lon) {
    if(!active_flight || !active_flight.paragliding_info) {
        return 0;
    }
    let paragliding_stats = active_flight.paragliding_info;
    let best_delta = Number.POSITIVE_INFINITY;
    let best_point = 0;
    for(let point in paragliding_stats) {
        let delta_lat = Math.abs(paragliding_stats[point].latitude - lat);
        let delta_lon = Math.abs(paragliding_stats[point].longitude - lon);
        let delta = delta_lat**2 + delta_lon**2;
        if(best_delta > delta) {
            best_delta = delta;
            best_point = point;
        }
    }
    return best_point;
}
function update_position(position_index) {
    let paragliding_stats = active_flight.paragliding_info;
    
    // Update cursor in 2D view only if it exists
    if (cursor) {
        const latlng = L.latLng(
            paragliding_stats[position_index].latitude,
            paragliding_stats[position_index].longitude
        );
        cursor.setLatLng(latlng);
    }
    
    // Update 3D marker if viewer exists
    if (cesium_paraglider_marker) {
        cesium_paraglider_marker.position = Cesium.Cartesian3.fromDegrees(
            paragliding_stats[position_index].longitude,
            paragliding_stats[position_index].latitude,
            paragliding_stats[position_index].gpsAltitude
        );
    }
    
    // Update info
    display_stats(paragliding_stats[position_index]);
    // Update speed gauge (Chart.js)
    update_speed_gauge(paragliding_stats[position_index].speed);
    // Update vario digital display
    const prevIdx = position_index == 0 ? 0 : position_index - 1;
    update_vario_display(
        paragliding_stats[position_index].vertical_speed,
        paragliding_stats[prevIdx].vertical_speed
    );
    // Update elevation cursor (Chart.js)
    if (elevation_chart) {
        elevation_cursor.x = paragliding_stats[position_index].distance_total;
        elevation_cursor.altText = paragliding_stats[position_index].gpsAltitude.toPrecision(4) + 'm';
        elevation_cursor.distText = (paragliding_stats[position_index].distance_total / 1000).toPrecision(4) + 'km';
        elevation_chart.update('none');
    }
    // Update auto play index
    play_index = position_index;
}

// Return elevation points, min, max and terrain elevation
function get_elevation(paragliding_data) {
    let elevation = Object.values(paragliding_data).map( item => item.gpsAltitude);
    let min = Math.min(...elevation);
    let max = Math.max(...elevation);
    let terrain_elevation = Object.values(paragliding_data).map(() => (min-50)); // Fill terrain with default values to min

    // If terrain elevation is available, use it
    if(paragliding_data[0].terrain_elevation != null) {
        terrain_elevation = Object.values(paragliding_data).map( item => item.terrain_elevation);
    }
    
    return [elevation, min, max, terrain_elevation];
}

function get_distance(paragliding_data) {
    let distance = Object.values(paragliding_data).map( item => item.distance_total);
    let min = distance[0];
    let max = distance[distance.length-1];
    
    return [distance, min, max];
}

function get_speed(paragliding_data) {
    let speed_data = Object.values(paragliding_data).map( item => item.speed);
    let min = Math.min(...speed_data);
    let max = Math.max(...speed_data);
    
    return [speed_data, min, max];
}

function get_vertical_speed(paragliding_data) {
    let vertical_speed_data = Object.values(paragliding_data).map( item => item.vertical_speed);
    let min = Math.min(...vertical_speed_data);
    let max = Math.max(...vertical_speed_data);
    
    return [vertical_speed_data, min, max];
}

// Refresh point stats
function display_stats(point) {
    document.getElementById("point_info_time").innerHTML = point.duration;
    document.getElementById("point_info_elevation_gps").innerHTML = point.gpsAltitude.toPrecision(4) + "m";
    if(point.terrain_elevation != null) {
        document.getElementById("point_info_terrain").innerHTML = point.terrain_elevation.toPrecision(4) + "m";
    }
    document.getElementById("point_info_speed").innerHTML = point.speed.toPrecision(3) + "km/h";
    document.getElementById("point_info_vario").innerHTML = point.vertical_speed.toPrecision(2) + "m/s";
    document.getElementById("point_info_distance").innerHTML = point.distance_total.toPrecision(4) + "m";
    document.getElementById("point_info_finesse").innerHTML = point.finesse.toPrecision(4);
    document.getElementById("point_info_bearing").innerHTML = point.bearing.toPrecision(4) + "°N";
}

// Update globals infos
function update_globals_infos(flight) {
    document.getElementById('flight_date').innerHTML = flight.flight_info.date;
    document.getElementById('flight_time').innerHTML = flight.flight_info.start_time;
    document.getElementById('logger').innerHTML = flight.flight_info.loggerType;
    document.getElementById('flight_duration').innerHTML = flight.flight_info.duration;
    document.getElementById('flight_high').innerHTML = flight.flight_info.high.toFixed(0) + "m";
    document.getElementById('flight_elevation').innerHTML = flight.flight_info.elevation_total.toFixed(0) + "m";
    
    document.getElementById('takeoff_time').innerHTML = flight.flight_info.start_time;
    document.getElementById('takeoff_elevation').innerHTML = flight.flight_info.elevation_start.toFixed(0) + "m";
    document.getElementById('takeoff_position').innerHTML = flight.paragliding_info[0].latitude.toFixed(6) + ", " + flight.paragliding_info[0].longitude.toFixed(6);

    document.getElementById('landing_time').innerHTML = flight.flight_info.stop_time;
    document.getElementById('landing_elevation').innerHTML = flight.flight_info.elevation_stop.toFixed(0) + "m";
    document.getElementById('landing_position').innerHTML = flight.paragliding_info[flight.flight_info.number_of_point-1].latitude.toFixed(6) + ", " + flight.paragliding_info[flight.flight_info.number_of_point-1].longitude.toFixed(6);
    
    document.getElementById('distance').innerHTML = flight.flight_info.distance_total.toFixed(0) + "m";
    document.getElementById('distance_takeoff_landing').innerHTML = flight.flight_info.distance_start_stop.toFixed(0) + "m";
    document.getElementById('distance_max_takeoff').innerHTML = flight.flight_info.distance_max_from_start.toFixed(0) + "m";
    document.getElementById('average_speed').innerHTML = flight.flight_info.average_speed.toPrecision(2) + "km/h";
    document.getElementById('max_speed').innerHTML = flight.flight_info.max_speed.toPrecision(2) + "km/h";
    document.getElementById('average_vertical_speed').innerHTML = flight.flight_info.average_vertical_speed.toPrecision(2) + "m/s";
    document.getElementById('min_vertical_speed').innerHTML = flight.flight_info.min_vertical_speed.toPrecision(2) + "m/s";
    document.getElementById('max_vertical_speed').innerHTML = flight.flight_info.max_vertical_speed.toPrecision(2) + "m/s";
    document.getElementById('elevation_max').innerHTML = flight.flight_info.elevation_max.toFixed(0) + "m";
    document.getElementById('over_takeoff_elevation').innerHTML = flight.flight_info.elevation_over_start.toFixed(0) + "m";

    const score = flight.flight_info.score;
    const glideIndex = flight.flight_info.glideIndex;
    let tierClass = 'score-tier-low';
    if (score.total >= 70) tierClass = 'score-tier-top';
    else if (score.total >= 40) tierClass = 'score-tier-good';
    else if (score.total >= 15) tierClass = 'score-tier-mid';

    document.getElementById('score_widget_cell').innerHTML = `
        <div class="score-widget">
            <div class="score-header">
                <span class="score-badge ${tierClass}">${score.total}/100</span>
                <span class="score-glide">Glide ${glideIndex}x</span>
            </div>
            <div class="score-bar">
                <span class="seg-maintien" style="width:${score.maintien}%"></span>
                <span class="seg-thermique" style="width:${score.thermique}%"></span>
                <span class="seg-extraction" style="width:${score.extraction}%"></span>
                <span class="seg-xc" style="width:${score.xc}%"></span>
            </div>
            <div class="score-tooltip">
                <div class="score-tooltip-title">Score : ${score.total}/100 · Glide ${glideIndex}x</div>
                <div class="score-tooltip-row"><span><span class="score-dot maintien"></span>Maintien</span><strong>${score.maintien}/35</strong></div>
                <div class="score-tooltip-row"><span><span class="score-dot thermique"></span>Thermique</span><strong>${score.thermique}/30</strong></div>
                <div class="score-tooltip-row"><span><span class="score-dot extraction"></span>Extraction</span><strong>${score.extraction}/20</strong></div>
                <div class="score-tooltip-row"><span><span class="score-dot xc"></span>XC</span><strong>${score.xc}/15</strong></div>
            </div>
        </div>
    `;
}

/* =========================================================================================================== */
/* ======================================== User Interface parameters ======================================== */
/* =========================================================================================================== */
// Chart.js instances & cursor state
var elevation_chart = null;
var speed_gauge_chart = null;
var elevation_cursor = { x: 0, altText: '', distText: '' };
var speed_gauge_value = 0;

// Chart.js plugin: vertical dotted cursor line + altitude/distance label on elevation chart
const elevationCursorPlugin = {
    id: 'elevationCursor',
    afterDatasetsDraw(chart) {
        const { ctx, chartArea, scales } = chart;
        if (!chartArea || !scales.x) return;
        const xPixel = scales.x.getPixelForValue(elevation_cursor.x);
        if (xPixel < chartArea.left || xPixel > chartArea.right) return;

        ctx.save();
        ctx.beginPath();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1;
        ctx.moveTo(xPixel, chartArea.top);
        ctx.lineTo(xPixel, chartArea.bottom);
        ctx.stroke();

        // Draw 2-line label near top of cursor line (flip to right if close to left edge)
        ctx.setLineDash([]);
        ctx.font = 'bold 10px Consolas, sans-serif';
        ctx.fillStyle = '#0f172a';
        const flipRight = (xPixel - chartArea.left) < 60;
        ctx.textAlign = flipRight ? 'left' : 'right';
        const textX = flipRight ? xPixel + 4 : xPixel - 4;
        ctx.fillText(elevation_cursor.altText, textX, chartArea.top + 11);
        ctx.fillText(elevation_cursor.distText, textX, chartArea.top + 23);
        ctx.restore();
    }
};

// Chart.js plugin: center title & numeric readout inside semi-circular speed gauge
const speedGaugeTextPlugin = {
    id: 'speedGaugeText',
    afterDraw(chart) {
        const { ctx, chartArea } = chart;
        if (!chartArea) return;
        const cx = (chartArea.left + chartArea.right) / 2;
        const bottom = chartArea.bottom;

        ctx.save();
        ctx.textAlign = 'center';
        ctx.fillStyle = '#1e293b';
        ctx.font = 'bold 12px Consolas, sans-serif';
        ctx.fillText('Speed km/h', cx, chartArea.top + 12);
        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 20px Consolas, sans-serif';
        ctx.fillText(Math.round(speed_gauge_value), cx, bottom - 8);
        ctx.restore();
    }
};

function update_speed_gauge(speed) {
    speed_gauge_value = Number.isFinite(speed) ? Math.max(0, speed) : 0;
    if (!speed_gauge_chart) return;
    const clamped = Math.min(60, speed_gauge_value);
    speed_gauge_chart.data.datasets[0].data = [clamped, Math.max(0, 60 - clamped)];
    speed_gauge_chart.update('none');
}

function update_vario_display(currentVario, prevVario) {
    const valEl = document.getElementById('vario_value');
    const deltaEl = document.getElementById('vario_delta');
    if (!valEl || !deltaEl) return;

    const cur = Number.isFinite(currentVario) ? currentVario : 0;
    const prev = Number.isFinite(prevVario) ? prevVario : cur;
    const delta = cur - prev;

    valEl.textContent = `${cur >= 0 ? '+' : ''}${cur.toFixed(1)} m/s`;
    deltaEl.classList.remove('up', 'down', 'flat');
    if (delta > 0.05) {
        deltaEl.textContent = `▲ +${delta.toFixed(1)}`;
        deltaEl.classList.add('up');
    } else if (delta < -0.05) {
        deltaEl.textContent = `▼ ${delta.toFixed(1)}`;
        deltaEl.classList.add('down');
    } else {
        deltaEl.textContent = '• 0.0';
        deltaEl.classList.add('flat');
    }
}
// Create map layers
var GeoportailFrance_plan = L.tileLayer('https://data.geopf.fr/wmts?REQUEST=GetTile&SERVICE=WMTS&VERSION=1.0.0&STYLE={style}&TILEMATRIXSET=PM&FORMAT={format}&LAYER=GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}', {
    attribution: '<a target="_blank" href="https://www.geoportail.gouv.fr/">Geoportail France</a>',
    bounds: [[-75, -180], [81, 180]],
    minZoom: 2,
    maxZoom: 18,
    apikey: 'choisirgeoportail',
    format: 'image/png',
    style: 'normal'
});
var GeoportailFrance_orthos = L.tileLayer('https://data.geopf.fr/wmts?REQUEST=GetTile&SERVICE=WMTS&VERSION=1.0.0&STYLE={style}&TILEMATRIXSET=PM&FORMAT={format}&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}', {
    attribution: '<a target="_blank" href="https://www.geoportail.gouv.fr/">Geoportail France</a>',
    bounds: [[-75, -180], [81, 180]],
    minZoom: 2,
    maxZoom: 19,
    apikey: 'choisirgeoportail',
    format: 'image/jpeg',
    style: 'normal'
});
var osm_fr = L.tileLayer('https://{s}.tile.openstreetmap.fr/osmfr/{z}/{x}/{y}.png', {
    maxZoom: 20,
    attribution: '&copy; OpenStreetMap France | &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
});
var OpenTopoMap = L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', {
    maxZoom: 17,
    attribution: 'Map data: &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors, <a href="http://viewfinderpanoramas.org">SRTM</a> | Map style: &copy; <a href="https://opentopomap.org">OpenTopoMap</a> (<a href="https://creativecommons.org/licenses/by-sa/3.0/">CC-BY-SA</a>)'
});
var Esri_WorldImagery = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
    attribution: 'Tiles &copy; Esri &mdash; Source: Esri, i-cubed, USDA, USGS, AEX, GeoEye, Getmapping, Aerogrid, IGN, IGP, UPR-EGP, and the GIS User Community'
});
var Green_background = L.tileLayer('ressources/green.png', {
    attribution: 'Green'
});

// Create layer control for map
var baseMaps = {
    "GeoportailFrance_plan": GeoportailFrance_plan,
    "GeoportailFrance_orthos": GeoportailFrance_orthos,
    "OpenStreetMap_Fr": osm_fr,
    "OpenTopoMap": OpenTopoMap,
    "Esri_WorldImagery": Esri_WorldImagery,
    "Green background": Green_background
};

/* =========================================================================================================== */
/* ========================================== Refresh and update Map ========================================= */
/* =========================================================================================================== */
// Calculate data and refresh map
async function update_map(flight) {
    // process only the newly loaded flight (flight has already been pushed into flights)
    user_message = document.getElementById('user_message');
    user_message.style.visibility = 'visible';
    await new Promise(resolve => setTimeout(resolve, 100)); // Give time to refresh display
    flight.process_flight_info();
    flight.process_flight_score();
    user_message.style.visibility = 'hidden';

    if(! flight.paragliding_info[0].terrain_elevation) {
        // Process terrain elevation asynchronously for this flight
        let locations = flight.paragliding_info.get_positions_by_group(200);
        get_terrain_elevation(locations).then((elevations) => {
            flight.paragliding_info.set_terrain_elevation(elevations);
            flight.add_terrain_elevation_to_file_content();
            // Refresh terrain elevation graph if this flight is currently active
            if (flight === active_flight && elevation_chart) {
                const [distData] = get_distance(flight.paragliding_info);
                elevation_chart.data.datasets[1].data = distData.map((x, idx) => ({
                    x: x,
                    y: elevations[idx]
                }));
                elevation_chart.update('none');
            }
        });
    }

    // redraw the map and stats for the selected/active flight
    refresh_map(active_flight || flight);
}

var cursor;
var start_marker;
var end_marker;
var cesium_viewer;
var cesium_paraglider_marker;
var cesium_polylines = [];  // array of Cesium polylines for multitracks
var cesium_entities = [];   // array of all Cesium entities to clean up

// helper for re-style tracks
function updatePolylineWeights() {
    flights.forEach(flight => {
        if (flight._polyline) {
            const weight = (flight === active_flight) ? selected_track_weight : default_track_weight;
            flight._polyline.setStyle({ weight: weight });
        }
    });
}
// Refresh map
function refresh_map(selectedFlight) {
    if(!selectedFlight) {
        return; // nothing to show
    }
    
    let paragliding_stats = selectedFlight.paragliding_info;

    // Update globals infos for the selected track
    update_globals_infos(selectedFlight);

    // Update comments
    if(selectedFlight.comment) {
        document.getElementById("comment_text").value = selectedFlight.comment;
    } else {    // Default value if no comments in file
        document.getElementById("comment_text").value = "site: \nmonitor: \n";
    }
    
    // If map does not exist, create it. Otherwise, just update the displayed tracks and stats
    if (cursor) {
        cursor.remove();
        start_marker.remove();
        end_marker.remove();
        flights.forEach((flight) => {
            if (flight._polyline) {
                flight._polyline.remove();
            }
        });
        // clear existing overlay information and drop control
        overlays = {};
        if (layerControl) {
            layerControl.remove();
            layerControl = null;
        }
    } else {
        map.off();
        map.remove();
        map = L.map('map', {
            center: [selectedFlight.center_lat, selectedFlight.center_lon],
            zoom: 13,
            layers: [GeoportailFrance_plan],
            zoomControl: false
        });
        var zoom_control = L.control.zoom({
            position: 'topright'
            }).addTo(map);
        var zoom_control_container = zoom_control.getContainer();
        zoom_control_container.id = "zoom_control";

        // Add measure tool once per map instance
        window.createMeasureTool(map);
    }   
    // create a layer control with any base maps; overlays added later
    layerControl = L.control.layers(baseMaps).addTo(map);
    var layerControl_container = layerControl.getContainer();
    layerControl_container.id = "layer_control";

    // update polyline weights when overlays reappear
    map.on('overlayadd', function(e) {
        updatePolylineWeights();
    });

    // Display UI elements
    document.getElementById('title').style.visibility = 'unset';
    document.getElementById('elevation').style.visibility = 'unset';
    document.getElementById('point_info').style.visibility = 'unset';
    document.getElementById('speed_gauge').style.visibility = 'hidden';
    document.getElementById('vario').style.visibility = 'hidden';
    document.getElementById('zoom_control').style.visibility = 'unset';
    document.getElementById('layer_control').style.visibility = 'unset';
    document.getElementById('control_buttons').style.visibility = 'unset';
    document.getElementById('visibility_button').style.visibility = 'unset';
    document.getElementById('play_stop_button').style.visibility = 'unset';
    document.getElementById('speed_button').style.visibility = 'unset';
    document.getElementById('comment_button').style.visibility = 'unset';
    document.getElementById('save_button').style.visibility = 'unset';
    document.getElementById('comment').style.visibility = 'hidden';
    document.getElementById('view_3D_button').style.visibility = 'unset';
    
    // Uncheck hidden objects
    document.getElementById('chkbx_speed_gauge').checked = false;
    document.getElementById('chkbx_vario').checked = false;

    // events
    window.addEventListener("keypress", (k) => key_commands(k));

    // Add icons
    var last_item = Object.keys(paragliding_stats).length-1 ;

    // draw all flights as polylines with unique color/weight and attach click handler
    let layers = [];
    flights.forEach((flight, index) => {
        const stats = flight.paragliding_info;
        // build array of [lat,lon] from stats
        const latlngs = [];
        for(let i in stats) {
            latlngs.push([stats[i].latitude, stats[i].longitude]);
        }
        const color = track_colors[index % track_colors.length];
        const weight = (flight === selectedFlight) ? selected_track_weight : default_track_weight;
        const pl = L.polyline(latlngs, {color: color, weight: weight});
        pl.addTo(map);
        pl.on('click', (e) => {
            if (window.distanceMeasure && window.distanceMeasure.isNotActive()) {
                // prevent the map click handler from toggling autorize_map_mousemove
                L.DomEvent.stopPropagation(e);
                // when a polyline is clicked, make it active and redraw
                active_flight = flight;
                refresh_map(flight);
            }
        });
        flight._polyline = pl; // store reference if needed later
        layers.push(pl);

        // add overlay entry
        const label = flight.file_name || ('Track ' + (index + 1));
        overlays[label] = pl;
    });

    // rebuild overlay control so it reflects current flights
    if (layerControl) {
        layerControl.remove();
    }
    layerControl = L.control.layers(baseMaps, overlays).addTo(map);
    var layerControl_container = layerControl.getContainer();
    layerControl_container.id = "layer_control";

    // keep measure tool positioned below the layer control
    const measureControlEl = map.getContainer().querySelector('.measure-control');
    if (measureControlEl && measureControlEl.parentNode) {
        measureControlEl.parentNode.appendChild(measureControlEl);
    }

    // ensure weights are correct after drawing
    updatePolylineWeights();

    // add markers only for selected flight (start, end, cursor)
    var start_icon = L.icon({iconUrl: 'ressources/marker-icon-g.png', iconSize: [25, 41], iconAnchor: [12, 41]});
    var end_icon = L.icon({iconUrl: 'ressources/marker-icon-r.png', iconSize: [25, 41], iconAnchor: [12, 41]});
    start_marker = L.marker([paragliding_stats[0].latitude, paragliding_stats[0].longitude], {icon: start_icon}).addTo(map);
    end_marker = L.marker([paragliding_stats[last_item].latitude, paragliding_stats[last_item].longitude], {icon: end_icon}).addTo(map);			
    var paraglider_icon = L.icon({iconUrl: 'ressources/paraglider.png', iconSize: [25, 23], iconAnchor: [12, 20]});
    cursor = L.marker([paragliding_stats[0].latitude, paragliding_stats[0].longitude], {icon: paraglider_icon});
    cursor.addTo(map);

    // var autorize_map_mousemove = true;

    if (!map_events_created) {
        map_events_created = true;
        // interaction on map (refers to active_flight internally via closest_point)
        map.on('mousemove', function(ev) {
            
            if( (auto_play_timer == 0) && (autorize_map_mousemove) && active_flight && window.distanceMeasure && window.distanceMeasure.isNotActive()) {
                var latlng = map.mouseEventToLatLng(ev.originalEvent);
                let idx = closest_point(latlng.lat, latlng.lng);
                update_position(idx);
            }
        });
        map.on('click', function(ev) {
            if (window.distanceMeasure && window.distanceMeasure.isNotActive()) {
                if(autorize_map_mousemove) {
                    autorize_map_mousemove = false;
                } else {
                    autorize_map_mousemove = true;
                }
                var latlng = map.mouseEventToLatLng(ev.originalEvent);
                let idx = closest_point(latlng.lat, latlng.lng);
                update_position(idx);
            }
        });

        // zoom the map to the polyline
        map.fitBounds(selectedFlight._polyline.getBounds());
    }

    // ===== graphs for selected flight (Chart.js) =====
    let [elevation_data, elevation_min, elevation_max, terrain_elevation] = get_elevation(paragliding_stats);
    let [distance_data, distance_min, distance_max] = get_distance(paragliding_stats);

    let [speed_data, speed_data_min, speed_data_max] = get_speed(paragliding_stats);
    let [vertical_speed_data, vertical_speed_data_min, vertical_speed_data_max] = get_vertical_speed(paragliding_stats);

    const toXY = (arr) => distance_data.map((x, idx) => ({ x: x, y: arr[idx] }));

    elevation_cursor.x = distance_data[0] || 0;
    elevation_cursor.altText = elevation_data[0].toPrecision(4) + 'm';
    elevation_cursor.distText = (paragliding_stats[0].distance_total / 1000).toPrecision(4) + 'km';

    if (elevation_chart) {
        elevation_chart.destroy();
    }
    const elevationCanvas = document.getElementById('elevation_canvas');
    elevation_chart = new Chart(elevationCanvas, {
        type: 'line',
        data: {
            datasets: [
                {
                    label: 'elevation',
                    data: toXY(elevation_data),
                    borderColor: '#1f77b4',
                    backgroundColor: '#1f77b4',
                    borderWidth: 2,
                    pointRadius: 0,
                    pointHoverRadius: 0,
                    yAxisID: 'yElevation'
                },
                {
                    label: 'terrain',
                    data: toXY(terrain_elevation),
                    borderColor: '#ff7f0e',
                    backgroundColor: 'rgba(255, 127, 14, 0.18)',
                    borderWidth: 1.5,
                    fill: 'start',
                    pointRadius: 0,
                    pointHoverRadius: 0,
                    yAxisID: 'yElevation'
                },
                {
                    label: 'speed',
                    data: toXY(speed_data),
                    borderColor: '#2ca02c',
                    backgroundColor: '#2ca02c',
                    borderWidth: 1.5,
                    pointRadius: 0,
                    pointHoverRadius: 0,
                    hidden: true,
                    yAxisID: 'ySpeed'
                },
                {
                    label: 'vario',
                    data: toXY(vertical_speed_data),
                    borderColor: '#d62728',
                    backgroundColor: '#d62728',
                    borderWidth: 1.5,
                    pointRadius: 0,
                    pointHoverRadius: 0,
                    hidden: true,
                    yAxisID: 'yVario'
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: false,
            parsing: false,
            normalized: true,
            interaction: {
                mode: 'index',
                axis: 'x',
                intersect: false
            },
            onHover: (event, elements) => {
                if (elements && elements.length > 0) {
                    const idx = elements[0].index;
                    if (idx !== play_index) {
                        update_position(idx);
                    }
                }
            },
            onClick: (event, elements) => {
                if (elements && elements.length > 0) {
                    update_position(elements[0].index);
                }
            },
            plugins: {
                tooltip: { enabled: false },
                legend: {
                    position: 'top',
                    align: 'start',
                    labels: {
                        boxWidth: 12,
                        padding: 8,
                        color: '#0f172a',
                        font: { family: 'Consolas, sans-serif', size: 11, weight: 'bold' }
                    }
                }
            },
            scales: {
                x: {
                    type: 'linear',
                    min: 0,
                    max: distance_max,
                    grid: { display: false },
                    ticks: {
                        color: '#0f172a',
                        font: { size: 10 },
                        callback: (val) => `${(val / 1000).toFixed(1)}km`
                    }
                },
                yElevation: {
                    position: 'left',
                    min: elevation_min - 50,
                    max: elevation_max + 50,
                    grid: { display: false },
                    ticks: {
                        color: '#0f172a',
                        font: { size: 10 },
                        maxTicksLimit: 5
                    }
                },
                ySpeed: {
                    position: 'right',
                    display: false,
                    min: speed_data_min - 5,
                    max: speed_data_max + 5,
                    grid: { display: false }
                },
                yVario: {
                    position: 'right',
                    display: false,
                    min: vertical_speed_data_min - 1,
                    max: vertical_speed_data_max + 1,
                    grid: { display: false }
                }
            }
        },
        plugins: [elevationCursorPlugin]
    });

    // Create speed gauge (Chart.js semi-circular doughnut)
    if (speed_gauge_chart) {
        speed_gauge_chart.destroy();
    }
    speed_gauge_value = paragliding_stats[0].speed || 0;
    const clampedInitSpeed = Math.min(60, Math.max(0, speed_gauge_value));
    speed_gauge_chart = new Chart(document.getElementById('speed_gauge_canvas'), {
        type: 'doughnut',
        data: {
            datasets: [{
                data: [clampedInitSpeed, Math.max(0, 60 - clampedInitSpeed)],
                backgroundColor: ['#15803d', 'rgba(148, 163, 184, 0.35)'],
                borderWidth: 0
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: false,
            rotation: -90,
            circumference: 180,
            cutout: '72%',
            layout: { padding: { top: 18, bottom: 2, left: 6, right: 6 } },
            plugins: {
                legend: { display: false },
                tooltip: { enabled: false }
            }
        },
        plugins: [speedGaugeTextPlugin]
    });

    // Initialize vario display
    update_vario_display(paragliding_stats[0].vertical_speed, paragliding_stats[0].vertical_speed);
}

/* =========================================================================================================== */
/* ================================================= 3D mode ================================================= */
/* =========================================================================================================== */

function view_3D_cmd() {    
    // Remove Leaflet map if it exists (to free memory and avoid conflicts with Cesium)
    if (typeof map !== 'undefined' && map !== null) {
        map.off();
        map.remove();
        map = null;
        cursor = null;
        start_marker = null;
        end_marker = null;
        
        cesium_polylines = [];
        cesium_entities = [];

        // 1. TA CLEF API ICI
        Cesium.Ion.defaultAccessToken = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJqdGkiOiI0MjQzY2JjMS04MzUwLTQwMjAtOGU3OS04YTllY2IxOGNmNzIiLCJpZCI6NDI2NDQyLCJpc3MiOiJodHRwczovL2lvbi5jZXNpdW0uY29tIiwiYXVkIjoidW5kZWZpbmVkX2RlZmF1bHQiLCJpYXQiOjE3Nzc3MzQwOTh9.PTbFo_76HwlflPAK7qaDiZfM6hVfOxd0IO6-wdWCj_M';

        // 2. Initialisation du Viewer avec le relief mondial (Terrain)
        cesium_viewer = new Cesium.Viewer('map', {
            terrain: Cesium.Terrain.fromWorldTerrain(),
            baseLayerPicker: false,
        });

        // 3. Add all flights as polylines with unique colors (multitracks support)
        let bounds = [];
        let flightPolylines = {}; // Map flight to polyline for click handling
        
        flights.forEach((flight, index) => {
            const stats = flight.paragliding_info;
            const cesium_track = [];
            
            for (let i = 0; i < stats.length(); i++) {
                cesium_track.push(stats[i].longitude);
                cesium_track.push(stats[i].latitude);
                cesium_track.push(stats[i].gpsAltitude);
                if (i === 0) {
                    bounds.push([stats[i].latitude, stats[i].longitude]);
                }
                if (i === stats.length() - 1) {
                    bounds.push([stats[i].latitude, stats[i].longitude]);
                }
            }

            // Get color for this flight
            const cesiumColor = getCesiumColor(track_colors[index % track_colors.length]);
            const lineWidth = (flight === active_flight) ? selected_track_weight : default_track_weight;

            // Add polyline for this flight
            const polyline = cesium_viewer.entities.add({
                name: flight.file_name || ('Track ' + (index + 1)),
                polyline: {
                    positions: Cesium.Cartesian3.fromDegreesArrayHeights(cesium_track),
                    width: lineWidth,
                    material: cesiumColor,
                    relativeToGround: false,
                    clampToGround: false
                }
            });
            
            // Store reference to flight for click handling
            polyline.flightIndex = index;
            polyline.flight = flight;
            flightPolylines[index] = polyline;
            cesium_polylines.push(polyline);
            cesium_entities.push(polyline);
        });

        // Add a single click handler for all polylines
        const handler = new Cesium.ScreenSpaceEventHandler(cesium_viewer.scene.canvas);
        handler.setInputAction(function onLeftClick(movement) {
            const pickedObject = cesium_viewer.scene.pick(movement.position);
            if (Cesium.defined(pickedObject) && pickedObject.id && pickedObject.id.flightIndex !== undefined) {
                const flight = pickedObject.id.flight;
                if (flight !== active_flight) {
                    active_flight = flight;
                    // Update polyline widths without full redraw
                    flights.forEach((f, idx) => {
                        if (flightPolylines[idx]) {
                            flightPolylines[idx].polyline.width = (f === active_flight) ? selected_track_weight : default_track_weight;
                        }
                    });
                }
            }
        }, Cesium.ScreenSpaceEventType.LEFT_CLICK);

        // 4. Add paraglider marker
        const start_point = active_flight.paragliding_info[0];
        cesium_paraglider_marker = cesium_viewer.entities.add({
            name: 'Parapente',
            position: Cesium.Cartesian3.fromDegrees(
                start_point.longitude,
                start_point.latitude,
                start_point.gpsAltitude
            ),
            billboard: {
                image: 'ressources/paraglider.png',
                scale: 1.0,
                verticalOrigin: Cesium.VerticalOrigin.BOTTOM
            }
        });
        cesium_entities.push(cesium_paraglider_marker);

        // 5. Zoom to all tracks
        cesium_viewer.zoomTo(cesium_viewer.entities);
    } else {
        // Clean up previous Cesium viewer if it exists
        if (cesium_viewer) {
            cesium_viewer.destroy();
            cesium_viewer = null;
            cesium_paraglider_marker = null;
            cesium_polylines = [];
            cesium_entities = [];
        }

        // Create map (global variable defined in common.js)
		map = L.map('map', {
			center: [47.00068424459144, 2.5548502515601577],
			zoom: 6,
			layers: [GeoportailFrance_plan],
			zoomControl: false
		});
		L.control.zoom({
			position: 'topright'
		}).addTo(map);

		// empty overlay control; tracks will be added later
		layerControl = L.control.layers(baseMaps, overlays).addTo(map);
        refresh_map(active_flight);
        map.fitBounds(active_flight._polyline.getBounds());
    }
}

// Convert Leaflet color names to Cesium colors
function getCesiumColor(colorName) {
    const colorMap = {
        'red': Cesium.Color.RED,
        'blue': Cesium.Color.BLUE,
        'green': Cesium.Color.GREEN,
        'orange': Cesium.Color.ORANGE,
        'purple': Cesium.Color.PURPLE,
        'black': Cesium.Color.BLACK,
        'yellow': Cesium.Color.YELLOW,
        'cyan': Cesium.Color.CYAN
    };
    return colorMap[colorName] || Cesium.Color.WHITE;
}