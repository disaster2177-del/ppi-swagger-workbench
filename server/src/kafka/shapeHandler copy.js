import * as turf from '@turf/turf';
import { geographicToLatLong } from '../services/helpers.js';

export const handleShapeList = (topicValue, topicName, ownShipPosition) => {

    const skipTopic = false;

    try {

        if (topicValue?.hasOwnProperty("shapeList") && skipTopic == false) {

            const topicShapeItems = topicValue.shapeList.map((shapeItem, idx) => {

                const shapeType = shapeItem.shape.type.split("_")[1] || "NA";
                const shapeKey = shapeType.toLowerCase();
                const shapeLabel = topicValue?.labelList?.[idx]?.text || "";
                let isDashed = false;
                let labelDetail = {
                    text: "label 11",
                    range: 3,
                    bearing: 51
                }

                // topicValue.shapeList

                const strokeTypeLength = shapeItem.aes.strokeType.split("_");

                isDashed = shapeItem.aes.strokeType.split("_")[strokeTypeLength - 1] === "CONTINUOUS" ? false : true;

                let geometry = null;

                if (shapeType === "POLYGON") {
                    const geometryPointsPolyGon = shapeItem?.shape?.info?.polygon?.vertices && shapeItem.shape.info?.[shapeKey].vertices.map(shapePoint => {
                        const rangeXLat = nmeaToDecimal(shapePoint.rngXLatDr);
                        const bearingYLong = nmeaToDecimal(shapePoint.brgYLongCr);

                        const { lat, lon } = geographicToLatLong(shapePoint.rngXLatDr, shapePoint.brgYLongCr, ownShipPosition);

                        return {
                            lat,
                            lon
                        }
                    })

                    geometry = {
                        points: geometryPointsPolyGon
                    }


                }

                if (shapeType === "LINE") {
                    const linePoints = [];

                    const start_rngXLatDr = shapeItem.shape.info.value?.["Common.ShapeLine"].startPoint.rngXLatDr;
                    const start_brgYLongCr = shapeItem.shape.info.value?.["Common.ShapeLine"].startPoint.brgYLongCr;

                    const end_rngXLatDr = shapeItem.shape.info.value?.["Common.ShapeLine"].endPoint.rngXLatDr;
                    const end_brgYLongCr = shapeItem.shape.info.value?.["Common.ShapeLine"].endPoint.brgYLongCr;

                    // const lineStartCoord = geographicToLatLong(start_rngXLatDr, start_brgYLongCr, ownShipPosition);
                    // const lineEndCoord = geographicToLatLong(end_rngXLatDr, end_brgYLongCr, ownShipPosition);

                    const lineStartCoord = { range: 2, bearing: 30 }
                    const lineEndCoord = { range: 4, bearing: 60 };

                    linePoints.push(lineStartCoord);
                    linePoints.push(lineEndCoord);

                    geometry = {
                        points: linePoints
                    }

                }

                if (shapeType === "CIRCLE") {

                    const start_rngXLatDr = shapeItem.shape.info.value?.["Common.ShapeCircle"].center;
                    const radius = shapeItem.shape.info.value?.["Common.ShapeCircle"].radius / 1852;
                    const lineStartCoord = geographicToLatLong(start_rngXLatDr.rngXLatDr, start_rngXLatDr.brgYLongCr, ownShipPosition);

                    geometry = {
                        center: {
                            lat: lineStartCoord.lat,
                            lon: lineStartCoord.lon
                        },
                        radius: radius
                    }

                }

                if (shapeType === "POINT") {

                    const coordPoint = shapeItem.shape.info.value?.["Common.Point2D"];

                    const lineStartCoord = geographicToLatLong(coordPoint.rngXLatDr, coordPoint.brgYLongCr, ownShipPosition);

                    geometry = {
                        position: {
                            lat: lineStartCoord.lat,
                            lon: lineStartCoord.lon
                        }
                    }

                }
                

                if (shapeType === "SECTOR") {
                    const rawCoord = shapeItem.shape.info.value?.["Common.ShapeSector"];

                    const centerCoord = geographicToLatLong(rawCoord.center.rngXLatDr, rawCoord.center.brgYLongCr, ownShipPosition);

                    const radiusNm = rawCoord.radius / 1852;

                    geometry = {
                        center: centerCoord,
                        startBearing: rawCoord.leftBearing,
                        endBearing: rawCoord.rightBearing,
                        innerRadius: 0,
                        outerRadius: radiusNm

                    }



                }




                return {
                    "id": `FIRING_SOLUTION_${idx + 1}`,
                    "source": topicName,
                    "topic": topicName,
                    "timestamp": 1795598481592,
                    "receivedAt": 1795598481592,
                    "kind": shapeType,
                    "identity": "NEUTRAL",
                    "label": shapeItem?.shape?.label || shapeLabel || "",
                    "ttlSec": 0,
                    "labelDetail": labelDetail,
                    "style": {
                        "color": "#ff9800",
                        "fill": "#ff9800",
                        "fillOpacity": 0.1,
                        dashed: false
                    },
                    "geometry": geometry,
                    "properties": {
                        "label": shapeItem?.shape?.label || shapeLabel || "",
                        "identity": "NEUTRAL",
                        "source": topicName,
                        "ttlSec": 0,
                        "style": {
                            "color": "#ff9800",
                            "fill": "#ff9800",
                            "fillOpacity": 0.1
                        },
                        "restriction": "No entry"
                    },
                    originalValue: topicValue

                }
            })

            return topicShapeItems



        }

        if (skipTopic === true) {

            const geometryArr = [];
            const shapeType = "LINE"

            const testPoint1 = { lat: 20.2181, lon: 69.6692 };
            const testPoint2 = { lat: 20.3047, lon: 70.0597 };
            const testPoint3 = { lat: 20.165, lon: 70.4219 };
            // const testPoint4 = {lat: 20.0036,lon:70.0106};

            geometryArr.push(testPoint1);
            geometryArr.push(testPoint2);
            geometryArr.push(testPoint3);

            const itemArrayList = geometryArr.map((el, idx) => {

                return {
                    "id": `FIRING_SOLUTION_${idx + 1}`,
                    "source": topicName,
                    "topic": topicName,
                    "timestamp": 1795598481592,
                    "receivedAt": 1795598481592,
                    "kind": shapeType,
                    "identity": "NEUTRAL",
                    "label": "",
                    "ttlSec": 0,
                    "style": {
                        "color": "#ff9800",
                        "fill": "#ff9800",
                        "fillOpacity": 0.1,
                        dashed: false
                    },
                    "geometry": {
                        points: geometryArr
                    },
                    "properties": {
                        "label": "",
                        "identity": "NEUTRAL",
                        "source": "topicName",
                        "ttlSec": 0,
                        "style": {
                            "color": "#ff9800",
                            "fill": "#ff9800",
                            "fillOpacity": 0.1
                        },
                        "restriction": "No entry"
                    },
                    originalValue: topicValue

                }


            })

            return itemArrayList



        }


    } catch (error) {
        console.log(`shape error:${error.message}`)
        return []
    }



}

function nmeaToDecimal(coord) {
    const raw = String(coord).trim();          // work with a string
    const negative = raw[0] === "-";          // capture sign, if present
    const value = raw.replace(/^-/, "");       // strip the sign for parsing

    // Determine if the value is latitude (ddmm.mmmm) or longitude (dddmm.mmmm)
    // by counting the integer‑part digits before the decimal point.
    const intPart = value.split(".")[0];
    const degLen = intPart.length === 4 ? 2 : 3;   // 2 for lat, 3 for lon

    const degrees = parseInt(value.slice(0, degLen), 10);
    const minutes = parseFloat(value.slice(degLen));

    const decimal = degrees + minutes / 60.0;
    return negative ? -decimal : decimal;
}

function rangeBearing(north, east) {
    const range = Math.sqrt(north * north + east * east);
    const bearingRad = Math.atan2(east, north);   // radians
    const bearingDeg = (bearingRad * 180 / Math.PI + 360) % 360;
    return { range, bearing: bearingDeg };
}

function nedToLatLonA(north, east, unit = 'm') {
    const lat0 = 20.00;
    const lon0 = 70.00;

    const FACTORS = {
        m: 1,
        yd: 0.9144,          // 1 yard = 0.9144 metres
        nm: 1852,            // 1 nautical mile = 1852 metres
    };

    const factor = FACTORS[unit] ?? 1;

    const northM = north * factor;
    const eastM = east * factor;

    const dLat = northM / 111132.92;  // degrees
    const dLon = eastM / (111412.84 * Math.cos(lat0 * Math.PI / 180));

    // const dLat = north / 111132.92;                     // deg
    // const dLon = east / (111412.84 * Math.cos(lat0 * Math.PI / 180));
    return { lat: lat0 + dLat, lon: lon0 + dLon };
}

function nedToLatLosan(north, east) {
    try {
        const lat0 = 20.00;
        const lon0 = 70.00;
        // Step 1: distance (km) & bearing (degrees)
        const distanceKm = Math.sqrt(north * north + east * east);        // metres → km
        const bearingDeg = (Math.atan2(-east, north) * 180 / Math.PI + 90 + 360) % 360;   // ° clockwise from north

        // Step 2: Compute destination point
        const origin = turf.point([lon0, lat0]);                                   // [lon, lat]
        const destination = turf.destination(origin, distanceKm, bearingDeg, { units: "nauticalmiles" });
        const [lng, lat] = destination.geometry.coordinates;                       // [lon, lat]

        return { lat, lon: lng };

    } catch (error) {
        return { lat: 20.00, lon: 70.00 };
    }

}

// function nedToLatLon(north, east) {
//     try {
//         const lat0 = 20.00;
//         const lon0 = 70.00;
//         // Step 1: distance (km) & bearing (degrees)
//         const distanceMeters = Math.sqrt(north * north + east * east) ;    
//         const distanceNm = distanceMeters / 1852;    // metres → km
//         const bearingDeg = (Math.atan2(-east, north) * 180 / Math.PI + 90 + 360) % 360;   // ° clockwise from north

//         // Step 2: Compute destination point
//         const origin = turf.point([lon0, lat0]);                                   // [lon, lat]
//         const destination = turf.destination(origin, distanceMeters,bearingDeg, { units: "nauticalmiles" });
//         const [lng, lat] = destination.geometry.coordinates;                       // [lon, lat]

//         return { lat, lon: lng };

//     } catch (error) {
//         return { lat:20.00, lon: 70.00 };
//     }

// }

function nedToLatLon(north, east) {
    try {
        const lat0 = 20.00;
        const lon0 = 70.00;
        const distanceMeters = Math.sqrt(north * north + east * east);
        const distanceNm = distanceMeters / 1852;

        // Rotated bearing by 90 degrees
        const bearingDeg = (Math.atan2(-east, north) * 180 / Math.PI + 90 + 360) % 360;

        const origin = turf.point([lon0, lat0]);
        const destination = turf.destination(origin, distanceNm, bearingDeg, { units: "nauticalmiles" });
        const [lng, lat] = destination.geometry.coordinates;

        // ---------------------------------------

        const nauticalMileToRadian = 0.00029088820866572;
        const xRadian = north * nauticalMileToRadian;
        const yRadian = east * nauticalMileToRadian;

        const referenceLatRadian = lat0 * Math.PI / 180;
        const referenceLonRadian = lon0 * Math.PI / 180;

        const newLatRadian = referenceLatRadian + yRadian;
        const newLonRadian = referenceLonRadian + xRadian;

        const newLat = newLatRadian * 180 / Math.PI;
        const newLon = newLonRadian * 180 / Math.PI;

        // return { lat, lon: lng };

        return { lat: newLat, lon: newLon };

    } catch (error) {
        return { lat: 20.00, lon: 70.00 };
    }
}
