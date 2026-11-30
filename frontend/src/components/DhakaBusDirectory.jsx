import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Bus,
  MapPin,
  ArrowLeftRight,
  Search,
  Clock,
  Ticket,
  Navigation,
  ChevronDown,
  ChevronUp,
  TrainFront,
  Compass,
  LayoutGrid,
  Sparkles,
  ArrowRight,
  Timer,
  Milestone,
  X,
  CheckCircle2,
} from 'lucide-react';
import { ALL_DHAKA_LOCATIONS } from '../utils/journeyPredictor.js';
import OSMTransitMap from './OSMTransitMap.jsx';
import { API_BASE, fetchWithTimeout } from '../api.js';

// Module-level cache so navigating between pages renders instantly
let cachedBuses = null;

function getServiceBadgeStyle(type = '') {
  const t = type.toLowerCase();
  if (t.includes('ac') && !t.includes('non-ac') && !t.includes('non ac')) {
    return {
      bar: 'from-sky-500 to-indigo-600',
      pill: 'bg-sky-50 text-sky-700 border-sky-200',
    };
  }
  if (t.includes('intercity') || t.includes('express')) {
    return {
      bar: 'from-amber-500 to-orange-500',
      pill: 'bg-amber-50 text-amber-700 border-amber-200',
    };
  }
  return {
    bar: 'from-indigo-500 to-violet-600',
    pill: 'bg-slate-100 text-slate-700 border-slate-200',
  };
}

export default function DhakaBusDirectory() {
  const [buses, setBuses] = useState(() => cachedBuses || []);
  const [loading, setLoading] = useState(() => !cachedBuses);
  const [error, setError] = useState(null);

  // Search mode: 'route' (Point to Point A -> B) or 'keyword' (Master Catalog)
  const [searchMode, setSearchMode] = useState('route');

  // Route search state
  const [fromLoc, setFromLoc] = useState('Savar');
  const [toLoc, setToLoc] = useState('Mirpur 10');
  const [routeResult, setRouteResult] = useState(null);
  const [routeSearching, setRouteSearching] = useState(false);
  const [routeSort, setRouteSort] = useState('RECOMMENDED'); // RECOMMENDED | CHEAPEST | FASTEST | FEWEST_STOPS

  // Keyword / Catalog search state
  const [keyword, setKeyword] = useState('');
  const [catalogFilter, setCatalogFilter] = useState('ALL'); // ALL, AC, NON_AC, POPULAR
  const [expandedBusId, setExpandedBusId] = useState(null);

  const mapSectionRef = useRef(null);

  // Load master bus directory on mount
  useEffect(() => {
    async function loadMasterBuses() {
      if (cachedBuses && cachedBuses.length) return;
      try {
        setLoading(true);
        const res = await fetchWithTimeout(`${API_BASE}/buses`);
        if (res.ok) {
          const json = await res.json();
          if (json && json.success) {
            cachedBuses = json.data || [];
            setBuses(cachedBuses);
          }
        }
      } catch (err) {
        setError('Could not load Dhaka bus directory: ' + err.message);
      } finally {
        setLoading(false);
      }
    }
    loadMasterBuses();
  }, []);

  const searchBetween = async (origin, destination) => {
    if (!origin || !destination) return;
    setRouteSearching(true);
    setError(null);

    try {
      const res = await fetchWithTimeout(
        `${API_BASE}/buses?from=${encodeURIComponent(origin)}&to=${encodeURIComponent(destination)}`
      );
      if (res.ok) {
        const json = await res.json();
        setRouteResult(json);
      } else {
        setRouteResult({
          available: false,
          count: 0,
          from: origin,
          to: destination,
          buses: [],
          message: `No direct bus is available for this route (${origin} → ${destination}).`,
        });
      }
    } catch {
      setError('Search failed. Please ensure the backend server is running.');
    } finally {
      setRouteSearching(false);
    }
  };

  // Trigger initial route search for Savar -> Mirpur 10 on mount
  useEffect(() => {
    searchBetween('Savar', 'Mirpur 10');
  }, []);

  const handleSearchRoute = (e) => {
    if (e) e.preventDefault();
    searchBetween(fromLoc, toLoc);
  };

  const handleQuickCorridor = (origin, destination) => {
    setFromLoc(origin);
    setToLoc(destination);
    setSearchMode('route');
    searchBetween(origin, destination);
  };

  const handleSwap = () => {
    const nextFrom = toLoc;
    const nextTo = fromLoc;
    setFromLoc(nextFrom);
    setToLoc(nextTo);
    if (nextFrom && nextTo) {
      searchBetween(nextFrom, nextTo);
    }
  };

  const toggleExpand = (id) => {
    setExpandedBusId((prev) => (prev === id ? null : id));
  };

  const scrollToMap = () => {
    mapSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // Compute sorted direct buses + highlight cheapest & most frequent
  const { sortedDirectBuses, minFare, minFreq } = useMemo(() => {
    const list = routeResult?.buses ? [...routeResult.buses] : [];
    if (list.length === 0) return { sortedDirectBuses: [], minFare: null, minFreq: null };

    const cheapest = Math.min(...list.map((b) => Number(b.fare_bdt) || 999));
    const fastest = Math.min(...list.map((b) => Number(b.frequency_min) || 999));

    if (routeSort === 'CHEAPEST') {
      list.sort((a, b) => (Number(a.fare_bdt) || 99) - (Number(b.fare_bdt) || 99));
    } else if (routeSort === 'FASTEST') {
      list.sort((a, b) => (Number(a.frequency_min) || 99) - (Number(b.frequency_min) || 99));
    } else if (routeSort === 'FEWEST_STOPS') {
      list.sort((a, b) => (Number(a.stops_on_journey) || 99) - (Number(b.stops_on_journey) || 99));
    }

    return { sortedDirectBuses: list, minFare: cheapest, minFreq: fastest };
  }, [routeResult, routeSort]);

  // Filtered list for catalog search
  const filteredBuses = useMemo(() => {
    return buses.filter((b) => {
      const isAc = (b.type || '').toUpperCase().includes('AC') && !(b.type || '').toUpperCase().includes('NON-AC');
      if (catalogFilter === 'AC' && !isAc) return false;
      if (catalogFilter === 'NON_AC' && isAc) return false;
      if (catalogFilter === 'POPULAR' && !['R26', 'R01', 'R05', 'R10', 'A-123', 'ITH-01'].some((c) => (b.route_code || '').includes(c))) {
        return false;
      }

      if (!keyword.trim()) return true;
      const q = keyword.toLowerCase().trim();
      const nameMatch = (b.name && b.name.toLowerCase().includes(q)) || (b.name_bn && b.name_bn.includes(q));
      const codeMatch = b.route_code && b.route_code.toLowerCase().includes(q);
      const stopsMatch = (b.stoppages || []).some((s) => s.toLowerCase().includes(q));
      const originMatch = (b.origin && b.origin.toLowerCase().includes(q)) || (b.destination && b.destination.toLowerCase().includes(q));
      return nameMatch || codeMatch || stopsMatch || originMatch;
    });
  }, [buses, keyword, catalogFilter]);

  return (
    <div className="space-y-6">
      {/* ── Crisp Editorial Transit Header ────────────────────────────────── */}
      <div className="relative overflow-hidden bg-white border border-slate-200 rounded-3xl p-6 shadow-xs">
        <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-emerald-500 via-indigo-600 to-cyan-500" />

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white flex items-center justify-center shadow-md shadow-indigo-600/20 shrink-0">
              <Bus className="w-6 h-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900">
                  Dhaka Public Transit Hub
                </h1>
                <span className="inline-flex items-center gap-1 text-[10.5px] font-bold uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                  <CheckCircle2 className="w-3 h-3" />
                  DTCA Verified
                </span>
                <span className="inline-flex items-center gap-1 text-[10.5px] font-bold uppercase tracking-wider bg-rose-50 text-rose-700 border border-rose-200 px-2.5 py-0.5 rounded-full">
                  <TrainFront className="w-3 h-3" />
                  MRT-6 Integrated
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-2xl leading-relaxed">
                Compare direct Dhaka bus routes, government-approved fares, boarding stoppages, and Metro Rail shortcuts on a live street map.
              </p>
            </div>
          </div>

          {/* Mode Toggle Switch */}
          <div className="flex items-center p-1 rounded-2xl bg-slate-100 border border-slate-200 self-start lg:self-auto text-xs font-semibold shrink-0">
            <button
              type="button"
              onClick={() => setSearchMode('route')}
              className={`px-4 py-2 rounded-xl transition-all flex items-center gap-2 cursor-pointer ${
                searchMode === 'route'
                  ? 'bg-white text-indigo-700 shadow-xs font-bold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Compass className="w-3.5 h-3.5" />
              <span>Route Planner</span>
            </button>
            <button
              type="button"
              onClick={() => setSearchMode('keyword')}
              className={`px-4 py-2 rounded-xl transition-all flex items-center gap-2 cursor-pointer ${
                searchMode === 'keyword'
                  ? 'bg-white text-indigo-700 shadow-xs font-bold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>All Routes ({buses.length || 41})</span>
            </button>
          </div>
        </div>
      </div>

      {/* ── MODE 1: Point-to-Point Route Planner ─────────────────────────── */}
      {searchMode === 'route' && (
        <div className="space-y-6">
          {/* Interactive Journey Search Card */}
          <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <h2 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-2">
                <MapPin className="w-4 h-4 text-indigo-600" />
                <span>Find Buses &amp; Transit Between Stops</span>
              </h2>
              <span className="text-[11px] text-slate-500 font-medium bg-slate-50 border border-slate-200 px-2.5 py-0.5 rounded-full">
                Stoppage-Level Matching
              </span>
            </div>

            <form onSubmit={handleSearchRoute} className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
              {/* Origin */}
              <div className="lg:col-span-5">
                <label className="text-[11px] font-bold text-slate-600 mb-1.5 flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-emerald-100 inline-block" />
                  <span>Start Location (কোথা থেকে)</span>
                </label>
                <div className="relative">
                  <input
                    type="text"
                    list="dhaka-origin-stops"
                    value={fromLoc}
                    onChange={(e) => setFromLoc(e.target.value)}
                    placeholder="e.g. Savar, Gabtoli, Uttara..."
                    spellCheck="false"
                    autoComplete="off"
                    className="w-full px-4 py-2.5 text-sm rounded-xl border border-slate-300 bg-slate-50/50 focus:bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 font-semibold pr-9 transition"
                  />
                  {fromLoc && (
                    <button
                      type="button"
                      onClick={() => setFromLoc('')}
                      aria-label="Clear origin"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 w-6 h-6 flex items-center justify-center rounded-full hover:bg-slate-200/70 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <datalist id="dhaka-origin-stops">
                  {ALL_DHAKA_LOCATIONS.map((loc) => (
                    <option key={loc} value={loc} />
                  ))}
                </datalist>
              </div>

              {/* Swap Button */}
              <div className="lg:col-span-1 flex items-center justify-center">
                <button
                  type="button"
                  onClick={handleSwap}
                  className="w-10 h-10 rounded-xl border border-slate-200 bg-slate-50 text-slate-600 hover:bg-indigo-50 hover:text-indigo-700 hover:border-indigo-200 flex items-center justify-center transition-all cursor-pointer active:scale-95"
                  title="Swap Origin and Destination"
                >
                  <ArrowLeftRight className="w-4 h-4" />
                </button>
              </div>

              {/* Destination */}
              <div className="lg:col-span-4">
                <label className="text-[11px] font-bold text-slate-600 mb-1.5 flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-500 ring-2 ring-rose-100 inline-block" />
                  <span>Destination (কোথায় যাবেন)</span>
                </label>
                <div className="relative">
                  <input
                    type="text"
                    list="dhaka-dest-stops"
                    value={toLoc}
                    onChange={(e) => setToLoc(e.target.value)}
                    placeholder="e.g. Mirpur 10, Farmgate, Motijheel..."
                    spellCheck="false"
                    autoComplete="off"
                    className="w-full px-4 py-2.5 text-sm rounded-xl border border-slate-300 bg-slate-50/50 focus:bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 font-semibold pr-9 transition"
                  />
                  {toLoc && (
                    <button
                      type="button"
                      onClick={() => setToLoc('')}
                      aria-label="Clear destination"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 w-6 h-6 flex items-center justify-center rounded-full hover:bg-slate-200/70 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <datalist id="dhaka-dest-stops">
                  {ALL_DHAKA_LOCATIONS.map((loc) => (
                    <option key={loc} value={loc} />
                  ))}
                </datalist>
              </div>

              {/* Search Button */}
              <div className="lg:col-span-2">
                <button
                  type="submit"
                  disabled={routeSearching}
                  className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm shadow-sm shadow-indigo-600/20 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 active:scale-95"
                >
                  {routeSearching ? (
                    <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  ) : (
                    <>
                      <Search className="w-4 h-4" />
                      <span>Find Buses</span>
                    </>
                  )}
                </button>
              </div>
            </form>

            {/* Quick Popular Corridors */}
            <div className="flex flex-wrap items-center gap-2 mt-4 pt-4 border-t border-slate-100 text-xs">
              <span className="text-slate-400 font-semibold text-[11px]">Popular Corridors:</span>
              {[
                ['Savar', 'Mirpur 10'],
                ['Mirpur 10', 'Farmgate'],
                ['Uttara', 'Motijheel'],
                ['Badda', 'Ashulia'],
                ['Mohammadpur', 'Abdullahpur'],
                ['Gazipur', 'Sadarghat'],
              ].map(([o, d]) => {
                const isActive =
                  fromLoc.toLowerCase() === o.toLowerCase() && toLoc.toLowerCase() === d.toLowerCase();
                return (
                  <button
                    key={`${o}-${d}`}
                    type="button"
                    onClick={() => handleQuickCorridor(o, d)}
                    className={`px-3 py-1 rounded-full border text-xs font-medium transition-all cursor-pointer inline-flex items-center gap-1 ${
                      isActive
                        ? 'bg-indigo-50 text-indigo-700 border-indigo-300 font-semibold'
                        : 'bg-slate-50 hover:bg-indigo-50 hover:text-indigo-700 border-slate-200 text-slate-600'
                    }`}
                  >
                    <span>{o}</span>
                    <ArrowRight className="w-3 h-3 opacity-60" />
                    <span>{d}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {error && (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}

          {/* ── Route Results Section ──────────────────────────────────────── */}
          {routeResult && (
            <div className="space-y-5">
              {/* Metro Rail Shortest Way Card */}
              {routeResult.metro_available && routeResult.shortest_way && (
                <div className="rounded-3xl border border-rose-200 bg-gradient-to-r from-rose-50/90 via-orange-50/40 to-white p-5 shadow-xs">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-start gap-3.5">
                      <div className="w-11 h-11 rounded-2xl bg-rose-600 text-white flex items-center justify-center shadow-md shadow-rose-600/20 shrink-0">
                        <TrainFront className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-rose-600 text-white inline-flex items-center gap-1">
                            <Sparkles className="w-3 h-3" />
                            Fastest Alternative · Metro Rail
                          </span>
                          <span className="text-[10.5px] font-bold text-rose-800 bg-rose-100 border border-rose-200 px-2.5 py-0.5 rounded-full">
                            Saves ~{routeResult.shortest_way.time_saved_min || 35}m vs Road Traffic
                          </span>
                        </div>
                        <h3 className="text-base font-bold text-slate-900 mt-1.5">
                          {routeResult.shortest_way.title} ({routeResult.shortest_way.title_bn || 'মেট্রোরেল'})
                        </h3>
                        <p className="text-xs text-slate-600 mt-0.5 max-w-2xl leading-relaxed">
                          {routeResult.shortest_way.reason ||
                            'Dhaka Metro Rail (MRT-6) provides the fastest, signal-free journey with trains every 5–8 minutes.'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-4 bg-white px-4 py-2.5 rounded-2xl border border-rose-200/80 shadow-2xs self-start sm:self-auto shrink-0 text-xs">
                      <div className="text-center">
                        <span className="text-[10px] text-slate-400 block uppercase font-bold">Est. Time</span>
                        <span className="text-sm font-extrabold text-rose-600">
                          ~{routeResult.shortest_way.est_time_min}m
                        </span>
                      </div>
                      <div className="w-px h-7 bg-slate-200" />
                      <div className="text-center">
                        <span className="text-[10px] text-slate-400 block uppercase font-bold">Fare</span>
                        <span className="text-sm font-extrabold text-emerald-700">
                          ৳{routeResult.shortest_way.fare_bdt || 45}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Results Header & Sort Controls */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                    <span>Direct Services</span>
                    <span className="px-2.5 py-0.5 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-100 font-bold">
                      {routeResult.from} → {routeResult.to}
                    </span>
                  </h3>
                  {routeResult.has_direct_bus && (
                    <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                      {routeResult.count} Available
                    </span>
                  )}
                </div>

                {sortedDirectBuses.length > 1 && (
                  <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200 text-[11px] font-semibold self-start sm:self-auto">
                    {[
                      { id: 'RECOMMENDED', label: 'Default' },
                      { id: 'CHEAPEST', label: 'Cheapest ৳' },
                      { id: 'FASTEST', label: 'Most Frequent' },
                      { id: 'FEWEST_STOPS', label: 'Fewest Stops' },
                    ].map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setRouteSort(s.id)}
                        className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                          routeSort === s.id
                            ? 'bg-white text-indigo-700 shadow-2xs font-bold'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Direct Bus Boarding-Pass Style Cards */}
              {routeResult.has_direct_bus && sortedDirectBuses.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {sortedDirectBuses.map((bus) => {
                    const isExpanded = expandedBusId === bus.id;
                    const stops = bus.journey_stoppages || [];
                    const style = getServiceBadgeStyle(bus.type);
                    const isCheapest = sortedDirectBuses.length > 1 && Number(bus.fare_bdt) === minFare;
                    const isFastest = sortedDirectBuses.length > 1 && Number(bus.frequency_min) === minFreq;

                    return (
                      <div
                        key={bus.id}
                        className="relative overflow-hidden bg-white rounded-2xl border border-slate-200 shadow-xs hover:border-indigo-300 hover:shadow-md transition-all flex flex-col justify-between"
                      >
                        {/* Top Accent Strip */}
                        <div className={`h-1.5 w-full bg-gradient-to-r ${style.bar}`} />

                        <div className="p-5 flex-1 flex flex-col justify-between">
                          <div>
                            {/* Card Header */}
                            <div className="flex items-start justify-between gap-3">
                              <div>
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  {isCheapest && (
                                    <span className="text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                                      Best Fare
                                    </span>
                                  )}
                                  {isFastest && (
                                    <span className="text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                                      Fast Headway
                                    </span>
                                  )}
                                </div>
                                <h4 className="text-base font-extrabold text-slate-900 leading-tight mt-1">
                                  {bus.name_bn || bus.name}
                                </h4>
                                {bus.name && bus.name !== bus.name_bn && (
                                  <p className="text-xs text-slate-500 font-medium mt-0.5">{bus.name}</p>
                                )}
                              </div>

                              <div className="flex flex-col items-end gap-1 shrink-0">
                                {bus.route_code && (
                                  <span className="text-[11px] font-bold font-mono px-2.5 py-0.5 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200">
                                    {bus.route_code}
                                  </span>
                                )}
                                <span className={`text-[10.5px] font-semibold px-2 py-0.5 rounded-md border ${style.pill}`}>
                                  {bus.type || 'Non-AC'}
                                </span>
                              </div>
                            </div>

                            {/* 3-Metric Telemetry Strip */}
                            <div className="grid grid-cols-3 gap-2.5 mt-4 text-xs">
                              <div className="p-2.5 rounded-xl bg-emerald-50/60 border border-emerald-100 text-center">
                                <span className="text-[10px] text-emerald-700/80 uppercase font-bold flex items-center justify-center gap-1">
                                  <Ticket className="w-3 h-3" /> Fare
                                </span>
                                <span className="text-base font-black text-emerald-700 block mt-0.5">
                                  ৳{bus.fare_bdt || 25}
                                </span>
                              </div>
                              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/70 text-center">
                                <span className="text-[10px] text-slate-500 uppercase font-bold flex items-center justify-center gap-1">
                                  <Timer className="w-3 h-3" /> Every
                                </span>
                                <span className="text-base font-extrabold text-slate-800 block mt-0.5">
                                  ~{bus.frequency_min}m
                                </span>
                              </div>
                              <div className="p-2.5 rounded-xl bg-indigo-50/60 border border-indigo-100 text-center">
                                <span className="text-[10px] text-indigo-700/80 uppercase font-bold flex items-center justify-center gap-1">
                                  <Milestone className="w-3 h-3" /> Trip
                                </span>
                                <span className="text-base font-extrabold text-indigo-700 block mt-0.5">
                                  {bus.stops_on_journey} Stops
                                </span>
                              </div>
                            </div>

                            {/* Connected Boarding -> Dropoff Transit Rail */}
                            <div className="mt-4 p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
                              <div className="relative pl-5 space-y-2.5 text-xs">
                                <div className="absolute left-[7px] top-2 bottom-2 w-0.5 border-l-2 border-dashed border-slate-300" />
                                <div className="relative flex items-center justify-between gap-2">
                                  <span className="absolute -left-5 w-3.5 h-3.5 rounded-full bg-emerald-500 border-2 border-white shadow-2xs" />
                                  <span className="text-[11px] font-semibold text-slate-500">Board</span>
                                  <span className="font-bold text-slate-900 truncate">{bus.from_stop}</span>
                                </div>
                                <div className="relative flex items-center justify-between gap-2">
                                  <span className="absolute -left-5 w-3.5 h-3.5 rounded-full bg-rose-500 border-2 border-white shadow-2xs" />
                                  <span className="text-[11px] font-semibold text-slate-500">Dropoff</span>
                                  <span className="font-bold text-slate-900 truncate">{bus.to_stop}</span>
                                </div>
                              </div>
                            </div>

                            {/* Expandable Visual Stoppage Timeline */}
                            {stops.length > 0 && (
                              <div className="mt-3.5">
                                <div className="flex items-center justify-between">
                                  <button
                                    type="button"
                                    onClick={() => toggleExpand(bus.id)}
                                    className="text-xs font-bold text-indigo-600 hover:text-indigo-800 inline-flex items-center gap-1.5 cursor-pointer"
                                  >
                                    <span>
                                      {isExpanded ? 'Hide Route Timeline' : `View Route Timeline (${stops.length} stops)`}
                                    </span>
                                    {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                                  </button>

                                  <button
                                    type="button"
                                    onClick={scrollToMap}
                                    className="text-[11px] font-semibold text-slate-500 hover:text-indigo-700 inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <Navigation className="w-3 h-3" />
                                    <span>Map</span>
                                  </button>
                                </div>

                                {isExpanded && (
                                  <div className="mt-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 max-h-56 overflow-y-auto">
                                    <div className="relative pl-5 space-y-2 text-xs">
                                      <div className="absolute left-[7px] top-2 bottom-2 w-0.5 bg-indigo-200" />
                                      {stops.map((s, idx) => {
                                        const isFirst = idx === 0;
                                        const isLast = idx === stops.length - 1;
                                        return (
                                          <div key={idx} className="relative flex items-center justify-between gap-2">
                                            <span
                                              className={`absolute -left-5 w-3 h-3 rounded-full border-2 border-white ${
                                                isFirst
                                                  ? 'bg-emerald-500 w-3.5 h-3.5 -left-[21px]'
                                                  : isLast
                                                  ? 'bg-rose-500 w-3.5 h-3.5 -left-[21px]'
                                                  : 'bg-indigo-400'
                                              }`}
                                            />
                                            <span
                                              className={`${
                                                isFirst
                                                  ? 'font-bold text-emerald-800'
                                                  : isLast
                                                  ? 'font-bold text-rose-800'
                                                  : 'font-medium text-slate-700'
                                              }`}
                                            >
                                              {s}
                                            </span>
                                            {isFirst && (
                                              <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded">
                                                START
                                              </span>
                                            )}
                                            {isLast && (
                                              <span className="text-[10px] font-bold text-rose-700 bg-rose-100 px-1.5 py-0.5 rounded">
                                                END
                                              </span>
                                            )}
                                          </div>
                                        );
                                      })}
                                    </div>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>

                          {/* Card Footer */}
                          <div className="mt-4 pt-3 border-t border-slate-100 text-[11px] text-slate-500 flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5">
                              <Clock className="w-3.5 h-3.5 text-slate-400" />
                              <span>{bus.operating_hours || '06:00 AM - 11:00 PM'}</span>
                            </span>
                            {bus.operator ? (
                              <span className="font-medium text-slate-600 truncate max-w-[180px]" title={bus.operator}>
                                {bus.operator}
                              </span>
                            ) : (
                              <span className="text-emerald-600 font-semibold">Daily Service</span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                !routeResult.has_direct_bus && (
                  <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 text-slate-800">
                    <div className="flex items-start gap-3">
                      <Bus className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                      <div>
                        <h4 className="text-sm font-bold text-slate-900">
                          No direct single bus found for {routeResult.from} → {routeResult.to}
                        </h4>
                        <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                          Refer to the interactive transit map below for recommended 2-bus transfer options and Metro Rail (MRT-6) connections.
                        </p>
                      </div>
                    </div>
                  </div>
                )
              )}

              {/* ── OpenStreetMap Detailed Transit Map ──────────────────────── */}
              <div ref={mapSectionRef}>
                <OSMTransitMap busTransit={routeResult} fromLocation={fromLoc} toLocation={toLoc} />
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── MODE 2: Comprehensive Dhaka Bus Master Catalog ────────────────── */}
      {searchMode === 'keyword' && (
        <div className="space-y-5">
          {/* Search & Category Filter Bar */}
          <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center gap-3 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 focus-within:bg-white focus-within:border-indigo-400 transition">
              <Search className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type="text"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder="Search bus name (e.g. ইতিহাস, রাজধানী, বৈশাখী, Welcome) or stoppage (Gabtoli, Savar, Farmgate)..."
                spellCheck="false"
                autoComplete="off"
                className="w-full text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none bg-transparent"
              />
              {keyword && (
                <button
                  type="button"
                  onClick={() => setKeyword('')}
                  className="text-xs font-semibold text-slate-400 hover:text-slate-600 px-2 py-0.5 rounded cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>

            {/* Filter Pills */}
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-slate-400 font-semibold text-[11px]">Filter:</span>
              {[
                { id: 'ALL', label: 'All Services' },
                { id: 'POPULAR', label: 'Popular Corridors' },
                { id: 'AC', label: 'AC Buses' },
                { id: 'NON_AC', label: 'Non-AC Buses' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setCatalogFilter(f.id)}
                  className={`px-3 py-1 rounded-full font-semibold transition cursor-pointer ${
                    catalogFilter === f.id
                      ? 'bg-indigo-600 text-white shadow-2xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {f.label}
                </button>
              ))}
              <span className="ml-auto text-xs text-slate-500 font-mono bg-slate-50 border border-slate-200 px-2.5 py-0.5 rounded-full">
                {filteredBuses.length} / {buses.length}
              </span>
            </div>
          </div>

          {loading ? (
            <div className="text-center py-16 text-xs text-slate-500">Loading Dhaka bus directory...</div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredBuses.map((bus) => {
                const isExpanded = expandedBusId === bus.id;
                const stops = bus.stoppages || [];
                const style = getServiceBadgeStyle(bus.type);

                return (
                  <div
                    key={bus.id}
                    className="relative overflow-hidden bg-white rounded-2xl border border-slate-200 shadow-xs hover:border-indigo-300 hover:shadow-md transition-all flex flex-col justify-between"
                  >
                    <div className={`h-1 w-full bg-gradient-to-r ${style.bar}`} />

                    <div className="p-5 flex-1 flex flex-col justify-between">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h4 className="text-base font-extrabold text-slate-900">
                              {bus.name_bn || bus.name}
                            </h4>
                            {bus.name && bus.name !== bus.name_bn && (
                              <p className="text-xs text-slate-500 font-medium mt-0.5">{bus.name}</p>
                            )}
                          </div>
                          {bus.route_code && (
                            <span className="text-[10.5px] font-bold font-mono px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200 shrink-0">
                              {bus.route_code}
                            </span>
                          )}
                        </div>

                        <div className="mt-2.5 text-xs font-bold text-slate-800 bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-200/70 flex items-center justify-between gap-2">
                          <span className="truncate">{bus.origin}</span>
                          <ArrowLeftRight className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                          <span className="truncate text-right">{bus.destination}</span>
                        </div>

                        <div className="grid grid-cols-2 gap-2 mt-3 text-xs">
                          <div className="p-2.5 rounded-xl bg-emerald-50/50 border border-emerald-100">
                            <span className="text-[10px] text-emerald-700/80 uppercase font-bold block">Fare Range</span>
                            <span className="font-extrabold text-emerald-700">
                              ৳{bus.fare_min_bdt || 15} – ৳{bus.fare_max_bdt || 45}
                            </span>
                          </div>
                          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/70">
                            <span className="text-[10px] text-slate-500 uppercase font-bold block">Frequency</span>
                            <span className="font-extrabold text-slate-800">Every {bus.frequency_min || 8}m</span>
                          </div>
                        </div>

                        {/* Stoppages */}
                        <div className="mt-3.5 flex items-center justify-between">
                          <button
                            type="button"
                            onClick={() => toggleExpand(bus.id)}
                            className="text-xs font-bold text-indigo-600 hover:text-indigo-800 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <span>{isExpanded ? 'Hide Stops' : `${stops.length} Stoppages`}</span>
                            {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                          </button>

                          {bus.origin && bus.destination && (
                            <button
                              type="button"
                              onClick={() => handleQuickCorridor(bus.origin, bus.destination)}
                              className="text-[11px] font-bold text-emerald-700 hover:text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-2.5 py-1 rounded-lg inline-flex items-center gap-1 cursor-pointer transition"
                            >
                              <span>Plan Route</span>
                              <ArrowRight className="w-3 h-3" />
                            </button>
                          )}
                        </div>

                        {isExpanded && (
                          <div className="mt-2.5 p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs max-h-44 overflow-y-auto">
                            <div className="flex flex-wrap gap-1">
                              {stops.map((s, idx) => (
                                <span
                                  key={idx}
                                  className="px-2 py-0.5 rounded-md bg-white text-slate-700 border border-slate-200 text-[10.5px] font-medium"
                                >
                                  {s}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="mt-4 pt-2.5 border-t border-slate-100 text-[11px] text-slate-500 flex items-center justify-between">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3 text-slate-400" />
                          {bus.first_bus || '06:00 AM'} – {bus.last_bus || '11:00 PM'}
                        </span>
                        <span className={`text-[10.5px] font-semibold px-2 py-0.5 rounded border ${style.pill}`}>
                          {bus.type || 'Non-AC'}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}

              {filteredBuses.length === 0 && (
                <div className="col-span-full py-12 text-center text-slate-400 text-xs">
                  No buses found matching &quot;{keyword}&quot;.
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
