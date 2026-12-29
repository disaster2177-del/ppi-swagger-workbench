# Health tab

Shows the health of every equipment or sensor (radar, sonar, …) as **Healthy**, **Not healthy** or
**Unavailable**. Click one to open a sidebar with everything published about it, updated live.

## Two levels of Kafka messages, joined on the equipment id

| Level | Setting | Default |
|---|---|---|
| 1. Status of all equipment | `HEALTH_STATUS_TOPICS` | `health.status` |
| 2. Details of one equipment | `HEALTH_DETAIL_TOPICS` | `health.radar:RADAR,health.sonar:SONAR,health.ais:AIS,health.gps:GPS,health.esm:ESM` |

Detail topics are written as `topic:equipmentId`; the id must match the one in the status message.
Case, spaces, `-` and `_` are ignored, so `Radar-1` matches `RADAR_1`. The equipment's name also
matches, if only one equipment has that name. Leave out `:equipmentId` when one topic carries several
equipment: the id is then read from the message, the Kafka key, or the last part of the topic name.

Equipment with a status but no details is listed too, and so is equipment with details but no status
(as Unavailable). The latest message per equipment is kept in memory, so after a server restart the
tab fills again as messages arrive.

## Message format

Any JSON works. Only the equipment id and the health value are interpreted. All of these are accepted
on the status topic:

```jsonc
{ "header": {}, "equipmentList": [{ "equipmentId": "RADAR", "name": "Radar", "healthStatus": "HEALTHY" }] }
[{ "id": "RADAR", "status": "OK" }, { "id": "SONAR", "status": "FAULT" }]
{ "equipmentId": "RADAR", "status": "HEALTH_STATUS_OK" }
{ "RADAR": "HEALTHY", "SONAR": "UNAVAILABLE" }
```

| Shown as | Published values, any case, with or without a prefix such as `HEALTH_STATUS_` |
|---|---|
| Healthy | HEALTHY, OK, GOOD, NORMAL, OPERATIONAL, SERVICEABLE, ONLINE, UP, AVAILABLE, PASS, NO_FAULT, NO_ERROR, `true` |
| Not healthy | NOT_HEALTHY, UNHEALTHY, FAULT, FAULTY, FAIL, FAILED, FAILURE, ERROR, DEGRADED, CRITICAL, BAD, DOWN, WARNING, ALARM, INOPERATIVE, UNSERVICEABLE, ABNORMAL, `false` |
| Unavailable | UNAVAILABLE, OFFLINE, DISCONNECTED, UNKNOWN, NO_DATA, N/A, and **anything not listed here**, including numbers |

The words are in `server/src/services/healthParser.js`. If your JSON uses other field names, set
`HEALTH_ID_FIELDS` and `HEALTH_STATUS_FIELDS` (comma separated, most important first; they replace the
defaults). Messages that can't be read are listed with the reason on the Health page.

`HEALTH_STALE_SEC=30` shows equipment as Unavailable when its status has not been published for 30
seconds. The default `0` keeps the last published status.

## How the JSON is shown

- Object: list of fields; nested objects expand.
- Array: table, one column per field; nested values in a cell open below the row, to any depth.
- Field names and values are shown as published. The JSON switch shows the message as JSON text.

## API

- `GET /api/equipment-health`: the joined data.
- `POST /api/ingest?topic=health.radar`: send a message without Kafka, for testing.
- Socket.IO: `health:snapshot`, `health:batch`.
