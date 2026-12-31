import 'server-only';
import { COLORS } from '@/config/app';
import { FARE_META, getLegFare, type FareTable } from '@/config/fares';
import { distanceMeters } from '@/lib/geo';
import { findNextDeparture, getIstanbulNow, parseDepartureTime, pickDefaultDayKind } from '@/lib/schedule';
import type {
  TripAlternative,
  TripLeg,
  TripLegMode,
  TripPlanRequest,
  TripPlanResponse,
  TripPoint,
} from '@/lib/trip';
import patternsRaw from '@/data/gtfs/patterns.json';
import shapesRaw from '@/data/gtfs/shapes.json';
import stopsAllRaw from '@/data/gtfs/stops-all.json';
import routesAllRaw from '@/data/gtfs/routes-all.json';
import marmarayRaw from '@/data/marmaray.json';
import { operatorForRouteId } from './operators';
import { getWalkRoute } from './ors';
import { getRouteSchedule } from './schedules';
import { getStopArrivals } from './transit';

/**
 * RAPTOR tabanlı uçtan uca toplu taşıma yolculuk planlayıcı.
 * - GTFS 787 yönlü hat deseni (otobüs + Akçaray) ve 43 Marmaray istasyonu üzerinde çalışır.
 * - Yapım aşamasındaki Gebze–Darıca Metrosu aktif yolculuk planlamasına KESİNLİKLE dahil edilmez.
 * - OpenRouteService yalnızca final seçilen alternatiflerin yürüyüş bacakları için kullanılır (kota korumalı).
 * - Marmaray tarife verisi doğrulanamadığında kesin kalkış/toplam süre uydurulmaz; açıkça not düşülür.
 */

interface TransitNode {
  id: string;
  name: string;
  lat: number;
  lng: number;
  kind: 'bus_stop' | 'marmaray';
  rawStopId?: string;
}

interface DirectedLine {
  id: string;
  routeCode: string;
  routeId: string | null;
  direction: string;
  headSign: string;
  mode: 'bus' | 'tram' | 'marmaray';
  color: string;
  operatorName: string;
  stopIds: string[];
  stopIndex: Map<string, number>;
  geometry: [number, number][] | null;
}

interface Footpath {
  toId: string;
  meters: number;
}

interface TransitGraph {
  nodes: Map<string, TransitNode>;
  lines: DirectedLine[];
  linesAtNode: Map<string, { lineIdx: number; stopPos: number }[]>;
  grid: Map<string, TransitNode[]>;
  footpaths: Map<string, Footpath[]>;
}

const CELL_DEG = 0.005; // ~550 m spatial grid
const cellKey = (lat: number, lng: number) => `${Math.floor(lat / CELL_DEG)},${Math.floor(lng / CELL_DEG)}`;

const g = globalThis as unknown as { __kzTransitGraph?: TransitGraph };

function buildGraph(): TransitGraph {
  if (g.__kzTransitGraph) return g.__kzTransitGraph;

  const nodes = new Map<string, TransitNode>();
  const grid = new Map<string, TransitNode[]>();

  const addNode = (n: TransitNode) => {
    nodes.set(n.id, n);
    const k = cellKey(n.lat, n.lng);
    const arr = grid.get(k);
    if (arr) arr.push(n);
    else grid.set(k, [n]);
  };

  // 1) Kocaeli GTFS durakları (otobüs + Akçaray)
  const stopsAll = stopsAllRaw as unknown as [string, string, number, number, number, string[]][];
  for (const s of stopsAll) {
    addNode({ id: `gtfs:${s[0]}`, rawStopId: s[0], name: s[1], lat: s[2], lng: s[3], kind: 'bus_stop' });
  }

  // 2) Marmaray istasyonları (43 istasyon)
  const mStations = marmarayRaw.stations as { id: string; name: string; lat: number; lng: number }[];
  for (const st of mStations) {
    addNode({ id: `marmaray:${st.id}`, rawStopId: st.id, name: `${st.name} (Marmaray)`, lat: st.lat, lng: st.lng, kind: 'marmaray' });
  }

  // 3) Yönlü hatlar (GTFS patterns + Marmaray 2 yön)
  const routesById = new Map((routesAllRaw as { id: string; shortName: string; longName: string }[]).map((r) => [r.id, r]));
  const patterns = patternsRaw as Record<string, Record<string, { shapeId: string; headsign: string; stopIds: string[] }>>;
  const shapes = shapesRaw as unknown as Record<string, [number, number][]>;

  const lines: DirectedLine[] = [];
  const linesAtNode = new Map<string, { lineIdx: number; stopPos: number }[]>();

  const registerLine = (line: DirectedLine) => {
    const lineIdx = lines.length;
    lines.push(line);
    for (let pos = 0; pos < line.stopIds.length; pos++) {
      const nid = line.stopIds[pos];
      const list = linesAtNode.get(nid);
      if (list) list.push({ lineIdx, stopPos: pos });
      else linesAtNode.set(nid, [{ lineIdx, stopPos: pos }]);
    }
  };

/**
 * Halka açık olmayan personel servis hatlarını (PS-P1..P10, PS-G1..G4, PS-K1..K5, P2+ vb.)
 * ve turistik turları (MEHTAP) toplu taşıma yolculuk planlamasından hariç tutar.
 * Not: P1 (Mevlana Kapalı Pazar - Mustafa Paşa - Trafo Meydan) halka açık pazar hattıdır.
 */
function isExcludedFromPublicTrip(code: string, longName: string): boolean {
  const c = code.trim().toUpperCase();
  if (/^PS-/i.test(c)) return true;
  if (/^P([2-9]|\d{2,})$/i.test(c)) return true;
  if (c === 'MEHTAP') return true;
  if (/PERSONEL/i.test(longName)) return true;
  return false;
}

  for (const [routeId, dirs] of Object.entries(patterns)) {
    const r = routesById.get(routeId);
    if (!r) continue;
    if (isExcludedFromPublicTrip(r.shortName, r.longName)) continue;
    const isTram = /^T[123]$/i.test(r.shortName);
    const op = operatorForRouteId(routeId);
    const color = isTram ? COLORS.akcaray : op.color;
    const operatorName = isTram ? 'Akçaray Tramvay' : op.name;

    for (const [dir, pat] of Object.entries(dirs)) {
      const stopIds: string[] = [];
      const stopIndex = new Map<string, number>();
      for (const sid of pat.stopIds) {
        const nid = `gtfs:${sid}`;
        if (!nodes.has(nid) || stopIndex.has(nid)) continue;
        stopIndex.set(nid, stopIds.length);
        stopIds.push(nid);
      }
      if (stopIds.length < 2) continue;
      registerLine({
        id: `${routeId}:${dir}`,
        routeCode: r.shortName,
        routeId,
        direction: dir,
        headSign: pat.headsign || r.longName || r.shortName,
        mode: isTram ? 'tram' : 'bus',
        color,
        operatorName,
        stopIds,
        stopIndex,
        geometry: shapes[pat.shapeId] ?? null,
      });
    }
  }

  // Marmaray 2 yön: Halkalı -> Gebze ve Gebze -> Halkalı
  const mGeom = (marmarayRaw.lines as [number, number][][])[0] ?? null;
  const mIdsHalkaliToGebze = mStations.map((s) => `marmaray:${s.id}`);
  const mIdsGebzeToHalkali = [...mIdsHalkaliToGebze].reverse();

  registerLine({
    id: 'marmaray:gebze-halkali',
    routeCode: 'Marmaray',
    routeId: null,
    direction: 'halkali',
    headSign: 'Gebze → Halkalı',
    mode: 'marmaray',
    color: COLORS.marmaray,
    operatorName: 'TCDD Taşımacılık',
    stopIds: mIdsGebzeToHalkali,
    stopIndex: new Map(mIdsGebzeToHalkali.map((id, i) => [id, i])),
    geometry: mGeom,
  });

  registerLine({
    id: 'marmaray:halkali-gebze',
    routeCode: 'Marmaray',
    routeId: null,
    direction: 'gebze',
    headSign: 'Halkalı → Gebze',
    mode: 'marmaray',
    color: COLORS.marmaray,
    operatorName: 'TCDD Taşımacılık',
    stopIds: mIdsHalkaliToGebze,
    stopIndex: new Map(mIdsHalkaliToGebze.map((id, i) => [id, i])),
    geometry: mGeom ? [...mGeom].reverse() : null,
  });

  const graph: TransitGraph = { nodes, lines, linesAtNode, grid, footpaths: new Map() };
  g.__kzTransitGraph = graph;
  return graph;
}

/** Spatial grid ile bir koordinata yakın durakları hızlıca bulur. */
function findNearbyNodes(graph: TransitGraph, pt: { lat: number; lng: number }, maxMeters: number, maxCount: number) {
  const latCell = Math.floor(pt.lat / CELL_DEG);
  const lngCell = Math.floor(pt.lng / CELL_DEG);
  const ring = Math.max(1, Math.ceil(maxMeters / 500));
  const found: { node: TransitNode; meters: number }[] = [];

  for (let dLat = -ring; dLat <= ring; dLat++) {
    for (let dLng = -ring; dLng <= ring; dLng++) {
      const bucket = graph.grid.get(`${latCell + dLat},${lngCell + dLng}`);
      if (!bucket) continue;
      for (const n of bucket) {
        const m = distanceMeters(pt, n);
        if (m <= maxMeters) found.push({ node: n, meters: m });
      }
    }
  }
  found.sort((a, b) => a.meters - b.meters);
  return found.slice(0, maxCount);
}

/** Bir duraktan aktarma yapılabilecek yakın duraklar (lazy önbellekli, <= 320 m). */
function getTransferFootpaths(graph: TransitGraph, nodeId: string): Footpath[] {
  const hit = graph.footpaths.get(nodeId);
  if (hit) return hit;
  const node = graph.nodes.get(nodeId);
  if (!node) return [];
  const near = findNearbyNodes(graph, node, 320, 14)
    .filter((x) => x.node.id !== nodeId)
    .map((x) => ({ toId: x.node.id, meters: x.meters }));
  graph.footpaths.set(nodeId, near);
  return near;
}

/** Hat geometrisinden yalnızca biniş ile iniş durakları arasındaki gerçek alt-segmenti keser. */
function sliceGeometry(
  geom: [number, number][] | null,
  from: { lat: number; lng: number },
  to: { lat: number; lng: number },
  fallbackStops: TransitNode[],
): [number, number][] | null {
  if (!geom || geom.length < 2) {
    // Gerçek güzergâh geometrisi yoksa düz çizgi uydurma!
    return null;
  }
  let iFrom = 0;
  let dFrom = Infinity;
  let iTo = geom.length - 1;
  let dTo = Infinity;

  for (let i = 0; i < geom.length; i++) {
    const p = { lat: geom[i][0], lng: geom[i][1] };
    const df = distanceMeters(from, p);
    if (df < dFrom) {
      dFrom = df;
      iFrom = i;
    }
    const dt = distanceMeters(to, p);
    if (dt < dTo) {
      dTo = dt;
      iTo = i;
    }
  }

  // Geometri sırası ters ise ters çevirerek dilimle
  let slice: [number, number][];
  if (iFrom <= iTo) {
    slice = geom.slice(iFrom, iTo + 1);
  } else {
    slice = geom.slice(iTo, iFrom + 1).reverse();
  }

  if (slice.length < 2) {
    // Çok kısa mesafe (1-2 durak) için en az 2 nokta
    if (fallbackStops.length >= 2 && dFrom < 250 && dTo < 250) {
      return [
        [from.lat, from.lng],
        [to.lat, to.lng],
      ];
    }
    return null;
  }
  return slice;
}

function polylineLengthMeters(pts: [number, number][]): number {
  let sum = 0;
  for (let i = 1; i < pts.length; i++) {
    sum += distanceMeters({ lat: pts[i - 1][0], lng: pts[i - 1][1] }, { lat: pts[i][0], lng: pts[i][1] });
  }
  return sum;
}

/** Araç içi tahmini seyahat süresi (dakika). */
function estimateRideMinutes(mode: 'bus' | 'tram' | 'marmaray', meters: number, stopCount: number): number {
  const speedMpm = mode === 'marmaray' ? 720 : mode === 'tram' ? 400 : 370; // m/dk (~43 / 24 / 22 km/s)
  const dwellMin = mode === 'marmaray' ? 0.55 : mode === 'tram' ? 0.35 : 0.35;
  return Math.max(2, Math.round(meters / speedMpm + Math.max(0, stopCount - 1) * dwellMin));
}

interface RawRideSegment {
  lineIdx: number;
  boardPos: number;
  alightPos: number;
  rideMinutes: number;
  rideMeters: number;
}

interface RawCandidate {
  originWalkMeters: number;
  destWalkMeters: number;
  transferWalkMeters: number;
  rides: RawRideSegment[];
  transferNodes: { fromNodeId: string; toNodeId: string; walkMeters: number }[];
  scoreMinutes: number;
}

/**
 * RAPTOR (3 tura kadar: doğrudan, 1 aktarma, 2 aktarma) ile aday toplu taşıma rotalarını bulur.
 */
function runRaptor(graph: TransitGraph, from: TripPoint, to: TripPoint): RawCandidate[] {
  const startNear = findNearbyNodes(graph, from, 1400, 14);
  const endNear = findNearbyNodes(graph, to, 1400, 14);
  if (!startNear.length || !endNear.length) return [];

  const endMap = new Map(endNear.map((x) => [x.node.id, x.meters]));
  const WALK_MPM = 75; // ~4.5 km/s ön eleme hızı (kullanıcıya gösterilmez, sadece sıralama için)
  const TRANSFER_PENALTY = 7; // dk aktarma + bekleme maliyeti

  interface Label {
    cost: number;
    prevNodeId: string | null;
    ride: RawRideSegment | null;
    transferWalk: { fromNodeId: string; toNodeId: string; meters: number } | null;
    originWalkMeters: number;
    usedRoutes: Set<string>;
  }

  // Round 0: başlangıç yürüyüşü
  const rounds: Map<string, Label>[] = [new Map()];
  const bestOverall = new Map<string, number>();

  for (const s of startNear) {
    const cost = s.meters / WALK_MPM;
    rounds[0].set(s.node.id, {
      cost,
      prevNodeId: null,
      ride: null,
      transferWalk: null,
      originWalkMeters: s.meters,
      usedRoutes: new Set(),
    });
    bestOverall.set(s.node.id, cost);
  }

  const candidates: RawCandidate[] = [];
  const MAX_ROUNDS = 3; // 0, 1 veya 2 aktarma

  for (let k = 1; k <= MAX_ROUNDS; k++) {
    const prevRound = rounds[k - 1];
    const curRound = new Map<string, Label>();
    rounds.push(curRound);

    // Önceki turda ulaşılan duraklardan geçen hatları topla (en erken biniş sırasıyla)
    const activeLines = new Map<number, { boardPos: number; boardNodeId: string; boardLabel: Label }>();
    for (const [nodeId, lbl] of prevRound.entries()) {
      const passing = graph.linesAtNode.get(nodeId);
      if (!passing) continue;
      for (const { lineIdx, stopPos } of passing) {
        const line = graph.lines[lineIdx];
        if (lbl.usedRoutes.has(line.routeCode)) continue; // Aynı hatta geri binme
        const ex = activeLines.get(lineIdx);
        if (!ex || stopPos < ex.boardPos || (stopPos === ex.boardPos && lbl.cost < ex.boardLabel.cost)) {
          activeLines.set(lineIdx, { boardPos: stopPos, boardNodeId: nodeId, boardLabel: lbl });
        }
      }
    }

    // Her aktif hattı gerçek durak sırasına göre ileri tara (`boardPos < alightPos`)
    for (const [lineIdx, entry] of activeLines.entries()) {
      const line = graph.lines[lineIdx];
      let bestBoardPos = entry.boardPos;
      let bestBoardLabel = entry.boardLabel;
      let cumMeters = 0;

      for (let pos = entry.boardPos + 1; pos < line.stopIds.length; pos++) {
        const prevNode = graph.nodes.get(line.stopIds[pos - 1])!;
        const curNode = graph.nodes.get(line.stopIds[pos])!;
        cumMeters += distanceMeters(prevNode, curNode);

        // Eğer bu durakta önceki turdan daha ucuz bir etiket varsa biniş noktasını güncelle
        const prevAtCur = prevRound.get(curNode.id);
        if (prevAtCur && !prevAtCur.usedRoutes.has(line.routeCode) && prevAtCur.cost < bestBoardLabel.cost) {
          bestBoardPos = pos;
          bestBoardLabel = prevAtCur;
          cumMeters = 0;
          continue;
        }

        const stopCount = pos - bestBoardPos;
        const rideMin = estimateRideMinutes(line.mode, cumMeters, stopCount);
        const arrivalCost = bestBoardLabel.cost + rideMin + (k > 1 ? TRANSFER_PENALTY : 0);

        const prevBest = bestOverall.get(curNode.id) ?? Infinity;
        if (arrivalCost < prevBest) {
          bestOverall.set(curNode.id, arrivalCost);
          const used = new Set(bestBoardLabel.usedRoutes);
          used.add(line.routeCode);
          curRound.set(curNode.id, {
            cost: arrivalCost,
            prevNodeId: line.stopIds[bestBoardPos],
            ride: { lineIdx, boardPos: bestBoardPos, alightPos: pos, rideMinutes: rideMin, rideMeters: cumMeters },
            transferWalk: null,
            originWalkMeters: bestBoardLabel.originWalkMeters,
            usedRoutes: used,
          });
        }
      }
    }

    // Hedefe yakın duraklara ulaşıldıysa adayları topla
    for (const [nodeId, lbl] of curRound.entries()) {
      const destWalk = endMap.get(nodeId);
      if (destWalk == null) continue;
      // Zinciri geri izle
      const rides: RawRideSegment[] = [];
      const transferNodes: { fromNodeId: string; toNodeId: string; walkMeters: number }[] = [];
      let curId: string | null = nodeId;
      let rIdx = k;
      let originWalkMeters = lbl.originWalkMeters;

      while (curId && rIdx > 0) {
        const l = rounds[rIdx].get(curId);
        if (!l) break;
        if (l.transferWalk) {
          transferNodes.unshift({
            fromNodeId: l.transferWalk.fromNodeId,
            toNodeId: l.transferWalk.toNodeId,
            walkMeters: l.transferWalk.meters,
          });
          curId = l.transferWalk.fromNodeId;
          continue;
        }
        if (l.ride) {
          rides.unshift(l.ride);
          originWalkMeters = l.originWalkMeters;
          curId = l.prevNodeId;
          rIdx--;
        } else {
          break;
        }
      }

      if (!rides.length) continue;
      const transferWalkMeters = transferNodes.reduce((s, t) => s + t.walkMeters, 0);
      candidates.push({
        originWalkMeters,
        destWalkMeters: destWalk,
        transferWalkMeters,
        rides,
        transferNodes,
        scoreMinutes: lbl.cost + destWalk / WALK_MPM,
      });
    }

    // Bir sonraki tur için yürüyüş aktarmalarını (footpaths) genişlet
    if (k < MAX_ROUNDS) {
      const snapshot = [...curRound.entries()];
      for (const [nodeId, lbl] of snapshot) {
        for (const fp of getTransferFootpaths(graph, nodeId)) {
          const walkCost = lbl.cost + fp.meters / WALK_MPM;
          if (walkCost < (bestOverall.get(fp.toId) ?? Infinity)) {
            bestOverall.set(fp.toId, walkCost);
            curRound.set(fp.toId, {
              cost: walkCost,
              prevNodeId: nodeId,
              ride: null,
              transferWalk: { fromNodeId: nodeId, toNodeId: fp.toId, meters: fp.meters },
              originWalkMeters: lbl.originWalkMeters,
              usedRoutes: new Set(lbl.usedRoutes),
            });
          }
        }
      }
    }
  }

  return candidates;
}

/** Aynı hat dizisine sahip yinelenen adayları tekilleştirip en iyi 3 alternatifi (En hızlı, En az aktarma, En az yürüyüş) seçer. */
function selectTopCandidates(graph: TransitGraph, raw: RawCandidate[]): { cand: RawCandidate; tags: TripAlternative['tags'] }[] {
  if (!raw.length) return [];

  // Aynı hat kombinasyonunda en düşük puanlıyı tut
  const bySig = new Map<string, RawCandidate>();
  for (const c of raw) {
    const sig = c.rides.map((r) => `${graph.lines[r.lineIdx].routeCode}:${graph.lines[r.lineIdx].direction}`).join('>');
    const ex = bySig.get(sig);
    if (!ex || c.scoreMinutes < ex.scoreMinutes) bySig.set(sig, c);
  }
  const unique = [...bySig.values()];

  const fastest = [...unique].sort((a, b) => a.scoreMinutes - b.scoreMinutes)[0];
  const fewest = [...unique].sort((a, b) => a.rides.length - b.rides.length || a.scoreMinutes - b.scoreMinutes)[0];
  const leastWalk = [...unique].sort(
    (a, b) =>
      a.originWalkMeters + a.destWalkMeters + a.transferWalkMeters -
        (b.originWalkMeters + b.destWalkMeters + b.transferWalkMeters) || a.scoreMinutes - b.scoreMinutes,
  )[0];

  const picked = new Map<RawCandidate, TripAlternative['tags']>();
  const addTag = (c: RawCandidate, tag: TripAlternative['tags'][number]) => {
    const arr = picked.get(c) ?? [];
    if (!arr.includes(tag)) arr.push(tag);
    picked.set(c, arr);
  };

  addTag(fastest, 'fastest');
  addTag(fewest, 'fewest_transfers');
  addTag(leastWalk, 'least_walking');

  // Hâlâ 3'ten az benzersiz alternatif varsa bir sonraki en hızlıyı ekle
  const bySpeed = [...unique].sort((a, b) => a.scoreMinutes - b.scoreMinutes);
  for (const c of bySpeed) {
    if (picked.size >= 3) break;
    if (!picked.has(c)) picked.set(c, []);
  }

  return [...picked.entries()].map(([cand, tags]) => ({ cand, tags }));
}

/** Tek bir yürüyüş bacağını ORS üzerinden gerçek rota olarak hesaplar (kota korumalı). */
async function buildWalkLeg(id: string, from: TripPoint, to: TripPoint): Promise<TripLeg> {
  const straight = distanceMeters(from, to);
  // 25 m altındaki aynı durak/kapı yürüyüşleri için ORS harcama
  if (straight < 25) {
    return {
      id,
      mode: 'walk',
      from,
      to,
      geometry: [
        [from.lat, from.lng],
        [to.lat, to.lng],
      ],
      color: '#2563EB',
      distanceMeters: Math.round(straight),
      durationMinutes: 1,
    };
  }
  try {
    const w = await getWalkRoute(from, to);
    return {
      id,
      mode: 'walk',
      from,
      to,
      geometry: w.geometry,
      color: '#2563EB',
      distanceMeters: Math.round(w.distanceMeters),
      durationMinutes: Math.max(1, Math.round(w.durationSeconds / 60)),
    };
  } catch {
    // Gerçek yürüyüş rotası alınamadığında kuş uçuşu mesafeyi yürüyüş rotası veya süresi gibi SUNMA!
    return {
      id,
      mode: 'walk',
      from,
      to,
      geometry: null,
      geometryUnavailable: true,
      color: '#2563EB',
      distanceMeters: null,
      durationMinutes: null,
    };
  }
}

/** İlk biniş bacağı için canlı KentKart varış süresi veya planlanan sefer saati bilgisi ekler. */
async function resolveFirstWait(
  line: DirectedLine,
  boardNode: TransitNode,
  departureTime: string | null,
): Promise<{ waitMinutes: number | null; waitSource: 'live' | 'scheduled' | 'unverified'; departureNote?: string }> {
  if (line.mode === 'marmaray') {
    return {
      waitMinutes: null,
      waitSource: 'unverified',
      departureNote: 'Marmaray sefer saatleri için resmî TCDD sorgulaması gerekir',
    };
  }

  // "Şimdi yola çık" seçiliyse ve durak gerçek GTFS otobüs durağıysa önce canlı varış kontrol et
  if (!departureTime && line.mode === 'bus' && boardNode.rawStopId) {
    try {
      const env = await getStopArrivals(boardNode.rawStopId);
      if (env.status === 'live' && env.data?.arrivals?.length) {
        const match = env.data.arrivals.find(
          (a) => a.displayRouteCode.toUpperCase() === line.routeCode.toUpperCase() && a.etaMinutes != null,
        );
        if (match && match.etaMinutes != null) {
          return {
            waitMinutes: Math.max(0, match.etaMinutes),
            waitSource: 'live',
            departureNote: match.etaMinutes <= 0 ? 'Şimdi (canlı)' : `${match.etaMinutes} dk (canlı)`,
          };
        }
      }
    } catch {}
  }

  // Planlanan sefer saatlerinden kontrol et (1 saat sunucu önbellekli)
  try {
    const sch = await getRouteSchedule(line.routeCode);
    const dir = sch.directions.find((d) => d.direction === line.direction) ?? sch.directions[0];
    if (dir && dir.days.length) {
      const dayKind = pickDefaultDayKind(dir.days.map((d) => d.kind));
      const day = dir.days.find((d) => d.kind === dayKind) ?? dir.days[0];
      if (day?.departures.length) {
        const target = departureTime ? parseDepartureTime(departureTime) : null;
        if (target) {
          const next = day.departures.find((d) => d.sortMinutes >= target.sortMinutes);
          if (next) {
            return {
              waitMinutes: Math.max(0, next.sortMinutes - target.sortMinutes),
              waitSource: 'scheduled',
              departureNote: `Planlanan kalkış: ${next.time} (ilk duraktan)`,
            };
          }
        } else {
          const info = findNextDeparture(day.departures);
          if (info.nextIndex >= 0) {
            return {
              waitMinutes: info.remainingMinutes,
              waitSource: 'scheduled',
              departureNote: `Planlanan kalkış: ${day.departures[info.nextIndex].time} (ilk duraktan)`,
            };
          }
        }
      }
    }
  } catch {}

  return { waitMinutes: null, waitSource: 'unverified' };
}

/**
 * Ana yolculuk planlama fonksiyonu.
 */
export async function planTrip(req: TripPlanRequest): Promise<TripPlanResponse> {
  const computedAt = new Date().toISOString();
  const warnings: string[] = [];
  const departureTime = req.departureTime?.trim() || null;

  // Yalnızca yürüyüş modu
  if (req.mode === 'walk') {
    const walkLeg = await buildWalkLeg('walk-direct', req.from, req.to);
    const alt: TripAlternative = {
      id: 'walk-only',
      tags: ['fastest', 'fewest_transfers'],
      totalDurationMinutes: walkLeg.durationMinutes,
      totalWalkMeters: walkLeg.distanceMeters,
      transferCount: 0,
      transferPoints: [],
      keyPoints: [
        { ...req.from, role: 'origin' },
        { ...req.to, role: 'destination' },
      ],
      totalWaitMinutes: 0,
      totalFare: { full: 0, student: 0, teacher: 0, senior60: 0 },
      hasUnpricedLeg: false,
      hasUnverifiedData: Boolean(walkLeg.geometryUnavailable),
      notes: walkLeg.geometryUnavailable
        ? ['OpenRouteService üzerinden gerçek yürüyüş rotası alınamadı; sahte süre üretilmedi.']
        : ['OpenRouteService gerçek yaya güzergâhı.'],
      legs: [walkLeg],
    };
    return {
      from: req.from,
      to: req.to,
      mode: 'walk',
      departureTime,
      alternatives: [alt],
      warnings: walkLeg.geometryUnavailable ? ['Yürüyüş rotası şu anda hesaplanamadı.'] : [],
      computedAt,
    };
  }

  const graph = buildGraph();
  const rawCandidates = runRaptor(graph, req.from, req.to);

  if (!rawCandidates.length) {
    warnings.push(
      'Seçilen başlangıç ve hedef arasında 2 aktarmaya kadar uygun toplu taşıma bağlantısı bulunamadı. Duraklara daha yakın bir nokta seçebilir veya yürüyüş modunu deneyebilirsiniz.',
    );
    return {
      from: req.from,
      to: req.to,
      mode: 'transit',
      departureTime,
      alternatives: [],
      warnings,
      computedAt,
    };
  }

  const selected = selectTopCandidates(graph, rawCandidates);

  // Final alternatiflerin yürüyüş bacakları (ORS) ve ilk biniş bekleme sürelerini paralel zenginleştir
  const alternatives: TripAlternative[] = await Promise.all(
    selected.map(async ({ cand, tags }, altIdx) => {
      const legs: TripLeg[] = [];
      const transferPoints: TripPoint[] = [];
      const keyPoints: TripAlternative['keyPoints'] = [{ ...req.from, role: 'origin' }];
      const notes: string[] = [];
      let hasUnverifiedData = false;
      let totalRideMin = 0;
      let totalWaitMin = 0;
      let hasWait = false;
      let totalWalkMeters = 0;
      let totalWalkMin = 0;
      let walkMissing = false;
      const totalFare: FareTable = { full: 0, student: 0, teacher: 0, senior60: 0 };
      let hasUnpricedLeg = false;

      const firstLine = graph.lines[cand.rides[0].lineIdx];
      const firstBoardNode = graph.nodes.get(firstLine.stopIds[cand.rides[0].boardPos])!;
      const lastRide = cand.rides[cand.rides.length - 1];
      const lastLine = graph.lines[lastRide.lineIdx];
      const lastAlightNode = graph.nodes.get(lastLine.stopIds[lastRide.alightPos])!;

      // 1) Başlangıç yürüyüşü
      const originWalk = await buildWalkLeg(`alt-${altIdx}-walk-start`, req.from, {
        lat: firstBoardNode.lat,
        lng: firstBoardNode.lng,
        label: firstBoardNode.name,
        stopId: firstBoardNode.rawStopId,
      });
      if (originWalk.geometryUnavailable) {
        walkMissing = true;
        hasUnverifiedData = true;
      } else {
        totalWalkMeters += originWalk.distanceMeters ?? 0;
        totalWalkMin += originWalk.durationMinutes ?? 0;
      }
      legs.push(originWalk);

      // 2) Toplu taşıma bacakları + aktarma yürüyüşleri
      for (let i = 0; i < cand.rides.length; i++) {
        const r = cand.rides[i];
        const line = graph.lines[r.lineIdx];
        const bNode = graph.nodes.get(line.stopIds[r.boardPos])!;
        const aNode = graph.nodes.get(line.stopIds[r.alightPos])!;
        const subNodes = line.stopIds.slice(r.boardPos, r.alightPos + 1).map((id) => graph.nodes.get(id)!);
        const slicedGeom = sliceGeometry(line.geometry, bNode, aNode, subNodes);
        const geomDist = slicedGeom ? Math.round(polylineLengthMeters(slicedGeom)) : Math.round(r.rideMeters);
        const stopCount = r.alightPos - r.boardPos;
        const rideMin = estimateRideMinutes(line.mode, geomDist, stopCount);

        let waitMinutes: number | null = null;
        let waitSource: 'live' | 'scheduled' | 'unverified' = 'unverified';
        let departureNote: string | undefined;

        if (i === 0) {
          const w = await resolveFirstWait(line, bNode, departureTime);
          waitMinutes = w.waitMinutes;
          waitSource = w.waitSource;
          departureNote = w.departureNote;
          if (waitMinutes != null) {
            totalWaitMin += waitMinutes;
            hasWait = true;
          }
        }

        if (line.mode === 'marmaray') {
          hasUnverifiedData = true;
          if (!notes.some((n) => n.includes('Marmaray'))) {
            notes.push(
              'Marmaray tarife verisi resmî API erişim kısıtı nedeniyle doğrulanamadığından kesin tren kalkışı ve toplam süre garanti edilemez.',
            );
          }
        }

        totalRideMin += rideMin;

        const boardPt: TripPoint = { lat: bNode.lat, lng: bNode.lng, label: bNode.name, stopId: bNode.rawStopId };
        const alightPt: TripPoint = { lat: aNode.lat, lng: aNode.lng, label: aNode.name, stopId: aNode.rawStopId };

        keyPoints.push({ ...boardPt, role: i === 0 ? 'board' : 'transfer' });
        if (i === cand.rides.length - 1) {
          keyPoints.push({ ...alightPt, role: 'alight' });
        }

        const legFare = getLegFare(line.mode, line.routeCode);
        if (legFare) {
          totalFare.full += legFare.full;
          totalFare.student += legFare.student;
          totalFare.teacher += legFare.teacher;
          totalFare.senior60 += legFare.senior60;
        } else {
          hasUnpricedLeg = true;
        }

        legs.push({
          id: `alt-${altIdx}-ride-${i}`,
          mode: line.mode as TripLegMode,
          from: boardPt,
          to: alightPt,
          geometry: slicedGeom,
          color: line.color,
          routeCode: line.routeCode,
          headSign: line.headSign,
          direction: line.direction,
          operatorName: line.operatorName,
          stopCount,
          distanceMeters: geomDist,
          durationMinutes: line.mode === 'marmaray' ? null : rideMin,
          waitMinutes,
          waitSource,
          departureNote,
          fare: legFare,
        });

        // Aktarma varsa yürüyüş bacağı ekle
        if (i < cand.rides.length - 1) {
          const nextRide = cand.rides[i + 1];
          const nextLine = graph.lines[nextRide.lineIdx];
          const nextBoardNode = graph.nodes.get(nextLine.stopIds[nextRide.boardPos])!;
          const nextBoardPt: TripPoint = {
            lat: nextBoardNode.lat,
            lng: nextBoardNode.lng,
            label: nextBoardNode.name,
            stopId: nextBoardNode.rawStopId,
          };
          transferPoints.push(alightPt);
          if (aNode.id !== nextBoardNode.id) {
            const xferWalk = await buildWalkLeg(`alt-${altIdx}-xfer-${i}`, alightPt, nextBoardPt);
            if (xferWalk.geometryUnavailable) {
              walkMissing = true;
              hasUnverifiedData = true;
            } else {
              totalWalkMeters += xferWalk.distanceMeters ?? 0;
              totalWalkMin += xferWalk.durationMinutes ?? 0;
            }
            legs.push(xferWalk);
          }
        }
      }

      // 3) Hedef yürüyüşü
      const destWalk = await buildWalkLeg(
        `alt-${altIdx}-walk-end`,
        { lat: lastAlightNode.lat, lng: lastAlightNode.lng, label: lastAlightNode.name, stopId: lastAlightNode.rawStopId },
        req.to,
      );
      if (destWalk.geometryUnavailable) {
        walkMissing = true;
        hasUnverifiedData = true;
      } else {
        totalWalkMeters += destWalk.distanceMeters ?? 0;
        totalWalkMin += destWalk.durationMinutes ?? 0;
      }
      legs.push(destWalk);
      keyPoints.push({ ...req.to, role: 'destination' });

      if (walkMissing) {
        notes.push('Bazı yürüyüş bölümleri için OpenRouteService rotası alınamadı; kuş uçuşu süre eklenmedi.');
      }
      if (hasUnpricedLeg) {
        notes.push('Marmaray ücreti durak sayısına göre TCDD kademeli tarifesinden ayrı hesaplanır.');
      }
      notes.push(FARE_META.disclaimer);

      const hasMarmaray = legs.some((l) => l.mode === 'marmaray');
      const totalDurationMinutes = hasMarmaray || walkMissing ? null : totalRideMin + totalWalkMin + totalWaitMin;

      return {
        id: `alt-${altIdx}`,
        tags,
        totalDurationMinutes,
        totalWalkMeters: walkMissing ? null : totalWalkMeters,
        transferCount: Math.max(0, cand.rides.length - 1),
        transferPoints,
        keyPoints,
        totalWaitMinutes: hasWait ? totalWaitMin : null,
        totalFare,
        hasUnpricedLeg,
        hasUnverifiedData,
        notes,
        legs,
      };
    }),
  );

  // Eğer en az biri Marmaray içeriyorsa üst uyarıya da ekle
  if (alternatives.some((a) => a.legs.some((l) => l.mode === 'marmaray'))) {
    warnings.push('Marmaray içeren alternatiflerde tarife verisi doğrulanamadığı için kesin kalkış ve toplam süre belirtilmez.');
  }

  return {
    from: req.from,
    to: req.to,
    mode: 'transit',
    departureTime,
    alternatives,
    warnings,
    computedAt,
  };
}
