import * as turf from '@turf/turf';
import { hasPosition } from '../services/normalizer.js';
import { feedPointToLatLon, geographicToLatLong, toLabelDetail } from '../services/helpers.js';

/**
 * labelList: labels of their own, drawn directly at their position. An entry without a
 * position can't be placed; it only serves as the default text of the shape at the same index.
 */
const standaloneLabels = (topicValue, topicName, ownShipPosition) =>
    (Array.isArray(topicValue?.labelList) ? topicValue.labelList : []).flatMap((entry, idx) => {
        const { position, orientation, style } = toLabelDetail(entry, ownShipPosition) ?? {};
        if (!hasPosition(position)) return [];
        return [{
            "id": `LABEL_${idx + 1}`,
            "source": topicName,
            "kind": "LABEL",
            "identity": "NEUTRAL",
            "label": entry.text ?? "",
            "labelDetail": { orientation, style },
            "ttlSec": 0,
            "style": { "color": "#ff9800" },
            "geometry": { position },
            originalValue: topicValue
        }];
    });

/**
 * The label of one shape: shape.label is the text, or an object { text, position, orientation, style };
 * the details may also be given in shape.labelDetail.
 */
const labelOfShape = (shape, listEntry, ownShipPosition) => {
    const own = shape?.label && typeof shape.label === "object" ? shape.label : { text: shape?.label };
    const fallback = listEntry && !hasPosition(toLabelDetail(listEntry, ownShipPosition)?.position) ? listEntry : undefined;
    return {
        text: own.text || shape?.labelDetail?.text || fallback?.text || "",
        detail: toLabelDetail({ ...fallback, ...own, ...shape?.labelDetail }, ownShipPosition)
    };
};

export const handleShapeList = (topicValue, topicName, ownShipPosition) => {

    const skipTopic = false;
    const labels = standaloneLabels(topicValue, topicName, ownShipPosition);

    try {

        if (topicValue?.hasOwnProperty("shapeList") && skipTopic == false) {

            const topicShapeItems = topicValue.shapeList.map((shapeItem, idx) => {

                const shapeType = shapeItem.shape.type.split("_")[1] || "NA";
                const shapeKey = shapeType.toLowerCase();
                const shapeLabel = labelOfShape(shapeItem.shape, topicValue?.labelList?.[idx], ownShipPosition);

                topicValue.shapeList

                const isDashed = shapeItem.aes.strokeType.split("STROKE_TYP_").at(-1) === "CONTINUOUS" ? false : true;

                let geometry = null;

                if (shapeType === "POLYGON") {
                    const geometryPointsPolyGon = shapeItem?.shape?.info?.value?.["Common.ShapePolygon"]?.vertices && shapeItem.shape.info?.value?.["Common.ShapePolygon"].vertices.map(shapePoint => {
                        

                        const coordSystem = shapePoint.coordSys.split("COORD_SYS_").at(-1);

                        if(coordSystem==="CART_BOW"){
                            const pointVal = geographicToLatLong(shapePoint.rngXLatDr, shapePoint.brgYLongCr, ownShipPosition);
                            return pointVal
                        }

                        if(coordSystem==="GEOGRAPHIC"){
                            return {
                                lat:shapePoint.rngXLatDr,
                                lon:shapePoint.brgYLongCr
                            }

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

                    const startPoint = shapeItem.shape.info.value?.["Common.ShapeLine"].startPoint;
                    const endPoint = shapeItem.shape.info.value?.["Common.ShapeLine"].endPoint

                    const end_rngXLatDr = shapeItem.shape.info.value?.["Common.ShapeLine"].endPoint.rngXLatDr;
                    const end_brgYLongCr = shapeItem.shape.info.value?.["Common.ShapeLine"].endPoint.brgYLongCr;

                    const lineStartCoord = geographicToLatLong(start_rngXLatDr, start_brgYLongCr, ownShipPosition);
                    const lineEndCoord = geographicToLatLong(end_rngXLatDr, end_brgYLongCr, ownShipPosition);

                    const coordSystem = shapeItem.shape.info.value?.["Common.ShapeLine"]

                    const startPointCoordSys = startPoint.coordSys.split("COORD_SYS_").at(-1);
                    if (startPointCoordSys === "GEOGRAPHIC") {
                        linePoints.push({ lat: startPoint.rngXLatDr, lon: startPoint.brgYLongCr });
                    }

                    if (startPointCoordSys === "CART_BOW") {
                        const lineEndCoord = geographicToLatLong(startPoint.rngXLatDr, startPoint.brgYLongCr, ownShipPosition);
                        linePoints.push(lineEndCoord);
                    }

                    const endPointCoordSys = endPoint.coordSys.split("COORD_SYS_").at(-1);
                    if (endPointCoordSys === "GEOGRAPHIC") {
                        linePoints.push({ lat: endPoint.rngXLatDr, lon: endPoint.brgYLongCr });
                    }

                    if (endPointCoordSys === "CART_BOW") {
                        const lineEndCoord = geographicToLatLong(endPoint.rngXLatDr, endPoint.brgYLongCr, ownShipPosition);
                        linePoints.push(lineEndCoord);
                    }


                    geometry = {
                        points: linePoints
                    }

                }

                if (shapeType === "CIRCLE") {

                    geometry = {
                        center: {
                            lat: "",
                            lon: ""
                        },
                        radius: ""
                    }

                    const start_rngXLatDr = shapeItem.shape.info.value?.["Common.ShapeCircle"].center;
                    const radius = shapeItem.shape.info.value?.["Common.ShapeCircle"].radius / 1852;

                    const coordSystem = start_rngXLatDr.coordSys.split("COORD_SYS_").at(-1);

                    if (coordSystem === "GEOGRAPHIC") {
                        geometry.center = {
                            lat: start_rngXLatDr.rngXLatDr,
                            lon: start_rngXLatDr.brgYLongCr

                        }

                    }

                    if (coordSystem === "CART_BOW") {
                        const lineStartCoord = geographicToLatLong(start_rngXLatDr.rngXLatDr, start_rngXLatDr.brgYLongCr, ownShipPosition);
                        geometry.center = {
                            lat: lineStartCoord.lat,
                            lon: lineStartCoord.lon

                        }
                    }

                    // const lineStartCoord = geographicToLatLong(start_rngXLatDr.rngXLatDr, start_rngXLatDr.brgYLongCr, ownShipPosition);

                    geometry.radius = radius

                    // geometry = {
                    //     center: {
                    //         lat: lineStartCoord.lat,
                    //         lon: lineStartCoord.lon
                    //     },
                    //     radius: radius
                    // }

                }

                if (shapeType === "POINT") {

                    const coordPoint = shapeItem.shape.info.value?.["Common.Point2D"];

                    const coordSystem = shapeItem.shape.info.value?.["Common.Point2D"]?.coordSys.split("COORD_SYS_").at(-1);

                    if (coordSystem === "CART_BOW") {
                        const lineStartCoord = geographicToLatLong(coordPoint.rngXLatDr, coordPoint.brgYLongCr, ownShipPosition);

                        geometry = {
                            position: {
                                lat: lineStartCoord.lat,
                                lon: lineStartCoord.lon
                            }
                        }

                    }

                    if (coordSystem === "GEOGRAPHIC") {
                        // const lineStartCoord = geographicToLatLong(coordPoint.rngXLatDr, coordPoint.brgYLongCr, ownShipPosition);

                        geometry = {
                            position: {
                                lat: coordPoint.rngXLatDr,
                                lon: coordPoint.brgYLongCr
                            }
                        }

                    }


                }


                if (shapeType === "SECTOR") {
                    const rawCoord = shapeItem.shape.info.value?.["Common.ShapeSector"];

                    const centerCoord = feedPointToLatLon(rawCoord.center, ownShipPosition);


                    const radiusNm = rawCoord.radius / 1852;


                    geometry = {
                        center: centerCoord,
                        startBearing: rawCoord.leftBearing,
                        endBearing: rawCoord.rightBearing,
                        innerRadius: 0,
                        outerRadius: radiusNm

                    }



                }


                if (shapeType === "ELLIPSE") {
                    geometry = {
                        semiMajor: "",
                        semiMinor: "",
                        center: "",
                        orientation: ""
                    }

                    const value = shapeItem.shape.info.value;
                    const ellipse = value?.["Common.ShapeEllipse"];
                    const rawCoord = ellipse?.center;

                    // coordSys is on the centre point, as for the other shapes, or on the ellipse itself
                    const centerCoordSystem = (rawCoord?.coordSys ?? ellipse?.coordSys)?.split("COORD_SYS_").at(-1);

                    if (centerCoordSystem === "GEOGRAPHIC") {
                        geometry.center = { lat: rawCoord.rngXLatDr, lon: rawCoord.brgYLongCr }
                    }

                    if (centerCoordSystem === "CART_BOW") {

                        const centerCoord = geographicToLatLong(rawCoord.rngXLatDr, rawCoord.brgYLongCr, ownShipPosition);
                        geometry.center = centerCoord;
                    }

                    const majorAxis = (ellipse?.majorAxis ?? value?.majorAxis) / 1852;
                    const minorAxis = (ellipse?.minorAxis ?? value?.minorAxis) / 1852;

                    const majorAxisAngle = ellipse?.majorAxisAngle ?? value?.majorAxisAngle;
                    geometry.semiMinor = minorAxis;
                    geometry.semiMajor = majorAxis;
                    geometry.orientation = majorAxisAngle;


                }




                return {
                    "id": `FIRING_SOLUTION_${idx + 1}`,
                    "source": topicName,
                    "topic": topicName,
                    "timestamp": 1795598481592,
                    "receivedAt": 1795598481592,
                    "kind": shapeType,
                    "identity": "NEUTRAL",
                    "label": shapeLabel.text,
                    "labelDetail": shapeLabel.detail,
                    "ttlSec": 0,
                    "style": {
                        "color": "#ff9800",
                        "fill": "#ff9800",
                        "fillOpacity": 0.1,
                        dashed: false
                    },
                    "geometry": geometry,
                    "properties": {
                        "label": shapeLabel.text,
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

            return [...topicShapeItems, ...labels]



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


        return labels

    } catch (error) {
        console.log("shape error")
        return labels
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
