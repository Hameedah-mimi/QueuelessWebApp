import { useState, useEffect, useCallback } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import RoleNavbar from "../../components/layout/RoleNavbar";
import { useAuth } from "../../context/AuthContext";
import api from "../../api/client";
import {
  Search,
  Calendar,
  Clock,
  MapPin,
  Star,
  ArrowRight,
  Sparkles,
  Zap,
  RefreshCw,
  AlertCircle,
  Building2,
} from "lucide-react";

const HERO_IMAGE =
  "https://images.unsplash.com/photo-1521791136064-7986c2920216?auto=format&fit=crop&w=1500&q=85";

const FALLBACK_VENUE_IMAGE =
  "https://images.unsplash.com/photo-1585747860715-2ba37e788b70?auto=format&fit=crop&w=1200&q=80";

const ACTIVE_STATUSES = new Set([
  "pending",
  "confirmed",
  "rescheduled",
  "checked_in",
  "in_queue",
  "in_service",
  "in_progress",
]);

function getEndMs(a) {
  if (a.end_at) {
    const t = new Date(a.end_at).getTime();
    if (!Number.isNaN(t)) return t;
  }
  const startRaw = a.start_at || a.scheduled_at;
  if (startRaw) {
    const startMs = new Date(startRaw).getTime();
    if (!Number.isNaN(startMs)) {
      const mins = Number(a.duration_minutes || a.duration || 45);
      return startMs + mins * 60000;
    }
  }
  return null;
}

function getStartMs(a) {
  const raw = a.start_at || a.scheduled_at;
  const t = raw ? new Date(raw).getTime() : Number.MAX_SAFE_INTEGER;
  return Number.isNaN(t) ? Number.MAX_SAFE_INTEGER : t;
}

export default function CustomerHome() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [organizations, setOrganizations] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const loadDashboard = useCallback(async (isSilent = false) => {
    if (!isSilent) setLoading(true);
    else setRefreshing(true);
    setError(null);

    try {
      const [orgRes, aptRes] = await Promise.allSettled([
        api.get("/api/v1/organizations/"),
        api.get("/api/v1/appointments/", { params: { scope: "personal" } }),
      ]);

      if (orgRes.status === "fulfilled") {
        const rawOrgs = Array.isArray(orgRes.value.data)
          ? orgRes.value.data
          : orgRes.value.data?.results || [];
        setOrganizations(rawOrgs);
      }

      if (aptRes.status === "fulfilled") {
        const rawApts = Array.isArray(aptRes.value.data)
          ? aptRes.value.data
          : aptRes.value.data?.results || [];
        setAppointments(rawApts);
        setNowMs(Date.now());
      }

      if (orgRes.status !== "fulfilled" && aptRes.status !== "fulfilled") {
        throw new Error("Unable to reach server");
      }
    } catch (err) {
      console.error("Home load error:", err);
      setError("Could not load dashboard data from the backend.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
    const clock = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(clock);
  }, [loadDashboard]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    const q = searchQuery.trim();
    navigate(
      q ? `/customer/explore?q=${encodeURIComponent(q)}` : "/customer/explore",
    );
  };

  const activeAppointments = appointments
    .filter((a) => {
      const st = (a.status || "").toLowerCase();
      if (!ACTIVE_STATUSES.has(st)) return false;
      if (st === "in_progress" || st === "in_service" || st === "checked_in") {
        return true;
      }
      const endMs = getEndMs(a);
      return endMs === null || endMs > nowMs;
    })
    .sort((a, b) => getStartMs(a) - getStartMs(b));

  const nextAppointment = activeAppointments[0] || null;

  const firstName =
    user?.full_name?.split(" ")[0] ||
    user?.first_name ||
    user?.email?.split("@")[0] ||
    "there";

  const filteredOrgs = searchQuery.trim()
    ? organizations.filter((o) => {
        const q = searchQuery.trim().toLowerCase();
        return (
          (o.name || "").toLowerCase().includes(q) ||
          (o.category || "").toLowerCase().includes(q) ||
          (o.location || o.address || "").toLowerCase().includes(q)
        );
      })
    : organizations;

  return (
    <div className="min-h-screen bg-slate-50">
      <RoleNavbar />

      <main className="lg:ml-64 p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
        {/* Hero Banner */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          className="relative overflow-hidden rounded-3xl bg-[#102A43] text-white shadow-md border border-slate-200/40"
        >
          <img
            src={HERO_IMAGE}
            alt="QueueLess customer home"
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#0B1F33]/95 via-[#102A43]/85 to-[#16A6A1]/45" />

          <div className="relative z-10 p-6 sm:p-8 lg:p-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-3 max-w-2xl">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[11px] font-bold uppercase tracking-wider text-teal-300">
                <Sparkles size={13} />
                <p>Personal Workspace</p>
              </div>

              <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-white">
                Welcome back, {firstName}
              </h1>

              <p className="text-sm text-slate-200 leading-relaxed">
                Discover verified venues, reserve your slot ahead of time, and
                track live queues from anywhere.
              </p>

              <form
                onSubmit={handleSearchSubmit}
                className="pt-2 flex flex-col sm:flex-row gap-2.5 max-w-xl"
              >
                <div className="relative flex-1">
                  <Search
                    size={16}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                  />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search clinics, salons, auto care..."
                    className="w-full pl-10 pr-4 py-3 rounded-xl bg-white text-slate-900 placeholder:text-slate-400 text-xs sm:text-sm font-medium focus:outline-none focus:ring-2 focus:ring-teal-400"
                  />
                </div>
                <button
                  type="submit"
                  className="btn-primary px-6 py-3 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 shadow-sm shrink-0"
                >
                  Explore
                  <ArrowRight size={15} />
                </button>
              </form>
            </div>

            <div className="flex flex-wrap lg:flex-col gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => loadDashboard(true)}
                disabled={refreshing}
                className="px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold inline-flex items-center gap-2 backdrop-blur-md border border-white/15 transition"
              >
                <RefreshCw
                  size={14}
                  className={refreshing ? "animate-spin text-teal-300" : ""}
                />
                <p>{refreshing ? "Syncing..." : "Refresh"}</p>
              </button>

              <Link
                to="/organization/create"
                className="px-4 py-2.5 rounded-xl bg-white text-[#102A43] hover:bg-teal-50 text-xs font-bold inline-flex items-center gap-2 shadow-sm transition"
              >
                <Building2 size={14} className="text-teal-600" />
                <p>Register a Business</p>
              </Link>
            </div>
          </div>
        </motion.section>

        {error && (
          <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900 font-semibold flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <AlertCircle size={16} className="text-amber-600 shrink-0" />
              <p>{error}</p>
            </div>
            <button
              type="button"
              onClick={() => loadDashboard()}
              className="underline font-bold shrink-0"
            >
              Retry
            </button>
          </div>
        )}

        {/* Quick Status Cards */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 rounded-3xl p-6 border border-slate-200 bg-white shadow-sm flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Calendar size={17} className="text-teal-600" />
                <h2 className="text-sm font-black text-slate-900 uppercase tracking-wider">
                  Upcoming Booking
                </h2>
              </div>
              <Link
                to="/customer/appointments"
                className="text-xs font-bold text-teal-700 hover:underline inline-flex items-center gap-1"
              >
                View All ({appointments.length})
                <ArrowRight size={13} />
              </Link>
            </div>

            {loading ? (
              <div className="py-8 flex flex-col items-center justify-center gap-3">
                <img
                  src="/queless.png"
                  alt="QueueLess"
                  className="h-10 w-auto animate-pulse"
                />
                <p className="text-xs text-slate-400">
                  Checking your bookings...
                </p>
              </div>
            ) : nextAppointment ? (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-2xl bg-slate-50 border border-slate-200">
                <div className="space-y-1.5 min-w-0">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-teal-50 text-teal-700 border border-teal-200 text-[10px] font-bold uppercase tracking-wider">
                    <p>
                      {(nextAppointment.status || "pending").replace("_", " ")}
                    </p>
                  </div>
                  <h3 className="text-base font-black text-slate-900 truncate">
                    {nextAppointment.service_name ||
                      nextAppointment.service?.name ||
                      "Scheduled Service"}
                  </h3>
                  <p className="text-xs text-slate-600 font-medium truncate">
                    {nextAppointment.organization_name ||
                      nextAppointment.organization?.name ||
                      "QueueLess Partner"}{" "}
                    ·{" "}
                    {nextAppointment.worker_name ||
                      nextAppointment.worker?.name ||
                      "Assigned Specialist"}
                  </p>
                  <div className="flex items-center gap-1.5 text-xs text-slate-500">
                    <Clock size={13} className="text-teal-600" />
                    <p>
                      {nextAppointment.date || "Scheduled"} at{" "}
                      {nextAppointment.time || "Confirmed Slot"}
                    </p>
                  </div>
                </div>

                <Link
                  to={`/customer/appointments/${nextAppointment.id}`}
                  className="btn-primary text-xs px-5 py-2.5 rounded-xl font-bold inline-flex items-center justify-center gap-1.5 shrink-0 shadow-sm"
                >
                  Manage Booking
                  <ArrowRight size={14} />
                </Link>
              </div>
            ) : (
              <div className="py-6 text-center space-y-3">
                <p className="text-xs font-semibold text-slate-600">
                  You have no upcoming appointments right now.
                </p>
                <Link
                  to="/customer/explore"
                  className="btn-primary text-xs px-5 py-2.5 rounded-xl font-bold inline-flex items-center gap-1.5 shadow-sm"
                >
                  Book an Appointment
                  <ArrowRight size={14} />
                </Link>
              </div>
            )}
          </div>

          <div className="rounded-3xl p-6 border border-teal-200 bg-gradient-to-br from-white via-white to-teal-50/40 shadow-sm flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="text-xs font-black uppercase tracking-wider text-teal-800 flex items-center gap-1.5">
                  <Zap size={15} className="text-teal-600" />
                  <p>Live Queue Status</p>
                </div>
                <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
              </div>

              <div className="space-y-1">
                <p className="text-3xl font-black text-slate-900">
                  {activeAppointments.length}
                </p>
                <p className="text-xs text-slate-500">
                  Active{" "}
                  {activeAppointments.length === 1 ? "ticket" : "tickets"} in
                  your queue pipeline
                </p>
              </div>
            </div>

            <Link
              to="/customer/queue"
              className="w-full py-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-sm transition"
            >
              Open Virtual Queue
              <ArrowRight size={13} />
            </Link>
          </div>
        </div>

        {/* Explore Businesses */}
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-black text-slate-900">
                Explore Businesses
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Pick a partner venue to view services and book an open slot
              </p>
            </div>
            <Link
              to="/customer/explore"
              className="text-xs font-bold text-teal-700 hover:underline inline-flex items-center gap-1 shrink-0"
            >
              See All
              <ArrowRight size={13} />
            </Link>
          </div>

          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-3">
              <img
                src="/queless.png"
                alt="QueueLess"
                className="h-10 w-auto animate-pulse"
              />
              <p className="text-xs text-slate-400">Loading nearby venues...</p>
            </div>
          ) : filteredOrgs.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredOrgs.slice(0, 6).map((org, idx) => {
                const rating = parseFloat(
                  org.rating_avg ?? org.rating ?? org.average_rating ?? 5.0,
                );
                const img =
                  org.image ||
                  org.cover_url ||
                  org.logo_url ||
                  FALLBACK_VENUE_IMAGE;

                return (
                  <motion.div
                    key={org.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: 0.25,
                      delay: Math.min(idx * 0.04, 0.2),
                    }}
                    className="rounded-3xl border border-slate-200 bg-white shadow-sm overflow-hidden flex flex-col justify-between hover:shadow-md hover:border-teal-300 transition group"
                  >
                    <div>
                      <div className="relative h-40 w-full bg-[#102A43] overflow-hidden">
                        <img
                          src={img}
                          alt={org.name}
                          className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                        />
                        <div className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-white/95 text-slate-900 text-[11px] font-bold inline-flex items-center gap-1 shadow-sm">
                          <Star
                            size={12}
                            className="text-amber-400 fill-amber-400"
                          />
                          <p>{rating.toFixed(1)}</p>
                        </div>
                      </div>

                      <div className="p-5 space-y-2">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-teal-600">
                          {org.category || "Professional Service"}
                        </p>
                        <h3 className="font-bold text-slate-900 text-base truncate">
                          {org.name}
                        </h3>
                        <div className="flex items-center gap-1.5 text-xs text-slate-500">
                          <MapPin
                            size={13}
                            className="text-teal-600 shrink-0"
                          />
                          <p className="truncate">
                            {org.location || org.address || "Lagos, Nigeria"}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="px-5 pb-5 pt-2 flex items-center gap-2">
                      <Link
                        to={`/customer/org/${org.id}`}
                        className="flex-1 py-2.5 px-3 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold text-center transition"
                      >
                        View Profile
                      </Link>
                      <Link
                        to={`/customer/org/${org.id}/book`}
                        className="flex-1 btn-primary py-2.5 px-3 rounded-xl text-xs font-bold text-center shadow-sm"
                      >
                        Book Now
                      </Link>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          ) : (
            <div className="rounded-3xl p-12 text-center border border-dashed border-slate-200 bg-white space-y-3 shadow-sm">
              <img
                src="/queless.png"
                alt="QueueLess"
                className="h-9 w-auto mx-auto opacity-80"
              />
              <p className="text-sm font-bold text-slate-900">
                No businesses found yet
              </p>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                Organizations created on the platform will appear here for
                customers to explore and book.
              </p>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
