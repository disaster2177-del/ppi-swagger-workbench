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