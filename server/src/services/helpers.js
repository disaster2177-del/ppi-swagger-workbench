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
 * Label placement of a feed message -> labelDetail for the normaliser, or undefined.
 * The position may be { lat, lon } or the feed's own coordinate object
 * { coordSys, rngXLatDr, brgYLongCr } (GEOGRAPHIC, or CART_BOW relative to own ship).
 */
export function toLabelDetail(raw, ownShipCoord) {
    if (!raw || typeof raw !== 'object') return undefined;
    const { position, orientation } = raw;
    if (position?.coordSys === undefined) return { position, orientation };

    const coordSystem = String(position.coordSys).split("COORD_SYS_").at(-1);
    if (coordSystem === "GEOGRAPHIC") {
        return { position: { lat: position.rngXLatDr, lon: position.brgYLongCr }, orientation };
    }
    if (coordSystem === "CART_BOW") {
        return { position: geographicToLatLong(position.rngXLatDr, position.brgYLongCr, ownShipCoord), orientation };
    }
    return { orientation };
}
