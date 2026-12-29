import { Kafka, logLevel } from 'kafkajs';
import { EventEmitter } from 'node:events';
import config from '../config.js';
import logger from '../logger.js';
import { parseJson } from '../services/healthParser.js';
import { getAdapter, TEXT_ADAPTERS } from './adapters/index.js';
import { handleShapeList } from './shapeHandler.js';
import { toLabelDetail } from '../services/helpers.js';
import { handleTacticalGraphics } from './topicControllers/TacticalGraphics.js';

/**
 * Subscribes to the configured topics and feeds every message into the ingest
 * pipeline. Reconnects automatically with back-off if the brokers are down.
 *
 * Events: "status" (status object)
 */
export class GeometryConsumer extends EventEmitter {
  constructor(pipeline, health) {
    super();
    this.health = health;
    this.pipeline = pipeline;
    this.topicAdapters = new Map(config.kafka.topics.map(({ topic, adapter }) => [topic, getAdapter(adapter)]));
    this.status = { state: 'idle', brokers: config.kafka.brokers, topics: config.kafka.topics, error: null };
    this.topics = [...new Set([...this.topicAdapters.keys(), ...(health?.topics ?? [])])];
    this.stopped = false;
    this.consumer = null;
    this.ownShipCoord = { lat: 20.00, lon: 70.00 };
  }

  async start() {
    if (!config.kafka.enabled) {
      this.#setStatus('disabled');
      logger.warn('Kafka consumer disabled (KAFKA_ENABLED=false)');
      return;
    }

    const kafka = new Kafka({
      clientId: config.kafka.clientId,
      brokers: config.kafka.brokers,
      ssl: config.kafka.ssl,
      sasl: config.kafka.sasl,
      logLevel: logLevel.WARN,
      retry: { retries: 5 },
    });

    // Create missing topics up front; on a fresh cluster subscribing to a
    // non-existent topic otherwise fails until a producer creates it.
    const ensureTopics = async () => {
      const admin = kafka.admin();
      try {
        await admin.connect();
        await admin.createTopics({ topics: this.topics.map((topic) => ({ topic })) });
      } catch (err) {
        logger.debug(`Could not create topics: ${err.message}`);
      } finally {
        await admin.disconnect().catch(() => { });
      }
    };

    let attempt = 0;
    while (!this.stopped) {
      try {
        this.#setStatus('connecting');
        await ensureTopics();
        this.consumer = kafka.consumer({ groupId: config.kafka.groupId });
        this.consumer.on(this.consumer.events.CRASH, ({ payload }) => {
          this.#setStatus('error', payload?.error?.message);
        });
        this.consumer.on(this.consumer.events.GROUP_JOIN, () => this.#setStatus('connected'));
        this.consumer.on(this.consumer.events.DISCONNECT, () => {
          if (!this.stopped) this.#setStatus('disconnected');
        });

        await this.consumer.connect();
        for (const topic of this.topics) {
          await this.consumer.subscribe({ topic, fromBeginning: config.kafka.fromBeginning });
        }
        await this.consumer.run({ eachMessage: (payload) => this.#handle(payload) });
        logger.info(`Kafka consumer running on [${this.topics.join(', ')}]`);
        return;
      } catch (err) {
        attempt += 1;
        const delay = Math.min(30_000, 1000 * 2 ** Math.min(attempt, 5));
        this.#setStatus('error', err.message);
        logger.error(`Kafka connection failed (${err.message}); retrying in ${delay / 1000}s`);
        await this.consumer?.disconnect().catch(() => { });
        await new Promise((r) => setTimeout(r, delay));
      }
    }
  }

  async stop() {
    this.stopped = true;
    await this.consumer?.disconnect().catch(() => { });
    this.#setStatus('stopped');
  }

  async #handle({ topic, partition, message }) {
    const meta = {
      topic,
      partition,
      offset: message.offset,
      key: message.key?.toString(),
    };
    const adapter = this.topicAdapters.get(topic);
    const raw = message.value?.toString() ?? '';
    if (this.health?.handles(topic)) {
      this.#handleHealth(raw, meta);
      if (!adapter) return; // health topics are not plotted on the PPI
    }
    if (TEXT_ADAPTERS.has(adapter)) {
      this.pipeline.ingest(raw, adapter, meta);
      return;
    }
    let value;
    try {
      value = JSON.parse(raw || 'null');
    } catch (err) {
      this.pipeline.ingest(null, () => {
        throw new Error(`Invalid JSON: ${err.message}`);
      }, meta);
      return;
    }
    let topicRead = false;
    if (topic === "GeometryType") {
      console.log("plotting received");
      topicRead = true;
      const shapes = handleShapeList(value, topic, this.ownShipCoord);
      if (shapes && shapes.length) {
        this.pipeline.ingest(shapes, adapter, meta);

      }

    }

    // this.pipeline.ingest(value, adapter, meta);
    if (topic === "holdDataType") {
      topicRead = true;
      const ownShipData = formatOwnShip(value);
      const ownShipPosition = ownShipData.geometry.position;
      this.ownShipCoord = ownShipPosition;
      this.pipeline.ingest(ownShipData, adapter, meta);
    }

    if (topic === "TrackType") {
      topicRead = true;
      const trackData = formatTracks(value, this.ownShipCoord);
      this.pipeline.ingest(trackData, adapter, meta);
    }

    if (topic === "=GraphicType") {
      topicRead = true;
      console.log("=GraphicType received");
      const formattedValue = handleTacticalGraphics(value, topic, this.ownShipCoord);
      this.pipeline.ingest(formattedValue, adapter, meta);
    }

    if (!topicRead) {
      topicRead = true;
      this.pipeline.ingest(value, adapter, meta);
    }


  }


  #handleHealth(raw, meta) {
    let value;
    try {
      value = parseJson(raw || 'null');
    } catch (err) {
      this.health.reject(meta.topic, `Invalid JSON: ${err.message}`, raw);
      return;
    }
    this.health.ingest(value, meta);
  }

  async #handlew({ topic, partition, message }) {
    try {
      const meta = {
        topic,
        partition,
        offset: message.offset,
        key: message.key?.toString(),
      };
      let value;
      const raw = message.value?.toString() ?? '';
      value = JSON.parse(raw || 'null');

      const adapter = this.topicAdapters.get(topic);

      if (TEXT_ADAPTERS.has(adapter)) {
        this.pipeline.ingest(raw, adapter, meta);
        return;
      }
      try {
        value = JSON.parse(raw || 'null');
      } catch (err) {
        // Pass through to the pipeline so it is counted and shown in the UI error log.
        this.pipeline.ingest(null, () => {
          throw new Error(`Invalid JSON: ${err.message}`);
        }, meta);
        return;
      }
      this.pipeline.ingest(value, adapter, meta);
      if (topic === "holdDataType") {
        const ownShipData = formatOwnShip(value);
        // this.pipeline.ingest(ownShipData, adapter, meta);
      }

      if (topic === "TrackType") {
        const trackData = formatTracks(value);
        // this.pipeline.ingest(trackData, adapter, meta);
      }

    } catch (error) {
      console.log("error")
    }



  }

  #setStatus(state, error = null) {
    this.status = { ...this.status, state, error, since: Date.now() };
    this.emit('status', this.status);
  }
}


const formatOwnShip = (topicValue) => {

  const value = {
    id: "OWNSHIP",
    kind: "OWNSHIP",
    source: "KAFKA",
    identity: "FRIEND",
    label: "OWN SHIP",
    timestamp: topicValue.header.timeStamp,
    //  receivedAt:topicValue.sasInfo.lastUpdateTime,
    geometry: {
      position: {
        lat: topicValue.osMotionDataInfo.latitude,
        lon: topicValue.osMotionDataInfo.longitude,
      },
    },
    properties: {
      heading: topicValue.osMotionDataInfo.courseOverGround,
      course: topicValue.osMotionDataInfo.courseOverGround,
      speed: topicValue.osMotionDataInfo.speedOverGround,
    },
  }

  const returnVal = {};
  return value
}


const categorySet = new Set([]);
const systemTrackIds = new Set([]);
const tractStatus = new Set([]);




const formatTracks = (topicValue, ownShipCoord) => {


  const domain = topicValue.category.split("_");

  const category = domain[2];

  // console.log(topicValue.category);
  tractStatus.add(topicValue.status);
  if (topicValue.category) {
    // console.log("category");
    const categoryVal = domain[2];

    categorySet.add(categoryVal);

    if (categoryVal === "AIR") {
      if (topicValue.systemTrackId == "15041") {
        // console.log("air")

      }
    }

  }

  const existingType = ["AIR", "SURFACE", "SUB"];

  systemTrackIds.add(topicValue.systemTrackId);

  if (!existingType.includes(category)) {
    if (topicValue.systemTrackId !== 111) {
      // console.log(category);

    }
  }

  let action = "UPSERT";

  const topicStatus = topicValue.status.split("_")[1];

  if (topicStatus === "DROP") {
    action = "DELETE"
  }

  const value = {
    id: topicValue.systemTrackId,
    kind: "TRACK",
    action: action,
    source: topicValue.commonInfo.nameSource,
    identity: topicValue.commonInfo.hostility,
    label: topicValue.systemTrackId,
    labelDetail: toLabelDetail(topicValue.labelDetail, ownShipCoord),
    timestamp: topicValue.header.timeStamp,
    receivedAt: topicValue.sasInfo.lastUpdateTime,
    ttlSec: 180,
    geometry: {
      position: {
        lat: topicValue.sasInfo.latitude,
        lon: topicValue.sasInfo.longitude,
      },
    },
    properties: {
      course: topicValue.sasInfo.course,
      speed: topicValue.sasInfo.speed,
      domain: existingType.includes(domain[2]) ? domain[2] : "SURFACE",
      platform: topicValue.commonInfo.name,
      altitude: topicValue.sasInfo.heightDepth,
      quality: 0,
    },
  }

  const returnVal = {};
  return value
}