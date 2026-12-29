export function geographicToLatLong(rngXLatDrNm, brgYLongCrNm, ownShipCoord) {
    try {

        const lat0 = ownShipCoord.lat;
        const lon0 = ownShipCoord.lon;

        const earthRadius = 6371000; // meters

        const nauticalMileToRadian = 0.00029088820866572;

        const rngXLatDr = rngXLatDrNm / 1852;

        const brgYLongCr = brgYLongCrNm / 1852

        // // Convert meters to radians
        // const xRadian = rngXLatDr / earthRadius;
        // const yRadian = brgYLongCr / earthRadius;

        const xRadian = rngXLatDr * nauticalMileToRadian;
        const yRadian = brgYLongCr * nauticalMileToRadian;

        const referenceLatRadian = lat0 * Math.PI / 180;
        const referenceLonRadian = lon0 * Math.PI / 180;

        const newLatRadian = referenceLatRadian + yRadian;
        const newLonRadian = referenceLonRadian + xRadian;

        const newLat = newLatRadian * 180 / Math.PI;
        const newLon = newLonRadian * 180 / Math.PI;

        return { lat: newLat, lon: newLon };


    } catch (error) {
        console.log(`geographicToLatLong error: ${error.message}`)

    }

}

/**
 * Feed coordinate { coordSys, rngXLatDr, brgYLongCr } -> { lat, lon }.
 * COORD_SYS_GEOGRAPHIC is already lat/lon; anything else is relative to own ship.
 */
export function feedPointToLatLon(point, ownShipCoord) {
    if (String(point.coordSys).endsWith("GEOGRAPHIC")) return { lat: point.rngXLatDr, lon: point.brgYLongCr };
    return geographicToLatLong(point.rngXLatDr, point.brgYLongCr, ownShipCoord);
}

/**
 * Label details of a feed message -> labelDetail for the normaliser, or undefined.
 * The position may be { lat, lon } or the feed's own coordinate object.
 */
export function toLabelDetail(raw, ownShipCoord) {
    if (!raw || typeof raw !== 'object') return undefined;
    const { position, orientation, style } = raw;
    return {
        position: position?.coordSys === undefined ? position : feedPointToLatLon(position, ownShipCoord),
        orientation,
        style,
    };
}
