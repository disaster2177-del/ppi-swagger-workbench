import { geographicToLatLong, toLabelDetail } from "../../services/helpers.js";

export const handleTacticalGraphics = (topicValue, topicName, ownShipPosition) => {

    try {
            let geometryType = undefined;
            let geometry = undefined;
        
            const masterType = topicValue.masterType.split("TACG_MASTER_TYP_")[1];
            const centerPoint = topicValue.info.centerPoint;
            const coordSystem = centerPoint.coordSys.split("COORD_SYS_")[1];
        
            if (masterType === "DATUM") {
                geometryType = "POINT";
                const calculatedPosition = geographicToLatLong(centerPoint.rngXLatDr, centerPoint.brgYLongCr, ownShipPosition);
                geometry = {
                    position: calculatedPosition
                }
            }
        
        
            return {
                "id": topicValue?.graphicId || "NA",
                "source": topicName,
                "topic": topicName,
                "timestamp": topicValue?.info?.updateTime,
                "receivedAt": topicValue?.info?.updateTime,
                "kind": geometryType,
                "identity": masterType,
                "label": masterType,
                "labelDetail": toLabelDetail(topicValue?.labelDetail, ownShipPosition),
                "ttlSec": 0,
                "style": {
                    "color": "#ff9800",
                    "fill": "#ff9800",
                    "fillOpacity": 0.1,
                    dashed: false
                },
                "geometry": geometry,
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
        
    } catch (error) {
        console.log(`ERROR:TacticalGraphicType:${error.message}`)
    }
}


