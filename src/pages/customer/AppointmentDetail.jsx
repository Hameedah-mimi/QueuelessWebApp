import { useState, useEffect, useCallback } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import RoleNavbar from "../../components/layout/RoleNavbar";
import api from "../../api/client";
import {
  ChevronLeft,
  MapPin,
  Calendar,
  Clock,
  User,
  ShieldCheck,
  AlertCircle,
  XCircle,
  CheckCircle2,
  Banknote,
  X,
  Phone,
  Sparkles,
  ArrowUpRight,
} from "lucide-react";

const FALLBACK_VENUE_IMAGE =
  "https://images.unsplash.com/photo-1521791136064-7986c2920216?auto=format&fit=crop&w=1400&q=85";

function formatSlotTime(iso) {
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

export default function AppointmentDetail() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [apt, setApt] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [rescheduleError, setRescheduleError] = useState(null);
  const [feedback, setFeedback] = useState(null);

  const [showReschedule, setShowReschedule] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [newDate, setNewDate] = useState("");
  const [rescheduleSlots, setRescheduleSlots] = useState([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [selectedSlotStart, setSelectedSlotStart] = useState("");

  const formatNaira = (amt) =>
    new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency: "NGN",
      maximumFractionDigits: 0,
    }).format(amt || 0);

  const mapAppointment = (d) => ({
    id: d.id,
    service: d.service_name || d.service?.name || "Specialized Service",
    serviceId: d.service?.id || null,
    org: d.organization_name || d.organization?.name || "Service Center",
    orgId: d.organization?.id || null,
    worker: d.worker_name || d.worker?.name || "Assigned Specialist",
    workerId: d.worker?.id || null,
    start_at: d.start_at,
    cancel_deadline: d.cancel_deadline,
    allowed_actions: d.allowed_actions || [],
    date: d.date || "Today",
    time: d.time || "Scheduled",
    duration: d.duration || d.duration_minutes || 45,
    price: parseFloat(d.price || d.service?.price || 0),
    status: (d.status || "pending").toLowerCase(),
    location:
      d.organization?.location || d.organization?.address || "Lagos, Nigeria",
    phone: d.organization?.phone || "+234 812 345 6789",
    image: d.organization?.image || d.organization?.cover_url || null,
  });

  const fetchDetail = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get(`/api/v1/appointments/${id}/`);
      const mapped = mapAppointment(res.data);
      setApt(mapped);
      setNewDate(mapped.date || new Date().toISOString().split("T")[0]);
    } catch (err) {
      console.error("Failed to load appointment:", err);
      setError("Could not retrieve appointment details from server.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchDetail();
  }, [fetchDetail]);

  useEffect(() => {
    if (!showReschedule || !apt?.serviceId || !newDate) return;
    let active = true;
    setLoadingSlots(true);
    setSelectedSlotStart("");
    const workerParam = apt.workerId ? `&worker=${apt.workerId}` : "";
    api
      .get(
        `/api/v1/services/${apt.serviceId}/availability/?date=${newDate}${workerParam}`,
      )
      .then((res) => {
        if (active) {
          setRescheduleSlots(
            Array.isArray(res.data?.slots) ? res.data.slots : [],
          );
        }
      })
      .catch(() => {
        if (active) setRescheduleSlots([]);
      })
      .finally(() => {
        if (active) setLoadingSlots(false);
      });
    return () => {
      active = false;
    };
  }, [showReschedule, apt?.serviceId, apt?.workerId, newDate]);

  const isPastCancelDeadline = () => {
    if (!apt?.cancel_deadline) return false;
    return Date.now() > new Date(apt.cancel_deadline).getTime();
  };

  const handleCancelConfirm = async () => {
    setActionLoading(true);
    setFeedback(null);
    try {
      const { data } = await api.post(`/api/v1/appointments/${id}/cancel/`, {
        reason: "Cancelled by customer",
      });
      setApt(mapAppointment(data));
      setShowCancelModal(false);
      setFeedback({
        type: "success",
        message: "Your appointment has been cancelled.",
      });
    } catch (err) {
      console.error("Cancel failed:", err);
      setShowCancelModal(false);
      setFeedback({
        type: "error",
        message:
          err.response?.data?.error?.message ||
          err.response?.data?.detail ||
          "Appointments cannot be cancelled within the deadline window.",
      });
    } finally {
      setActionLoading(false);
    }
  };

  const handleReschedule = async (e) => {
    e.preventDefault();
    if (!selectedSlotStart) return;

    setActionLoading(true);
    setRescheduleError(null);
    setFeedback(null);

    try {
      const { data } = await api.post(
        `/api/v1/appointments/${id}/reschedule/`,
        {
          start_at: selectedSlotStart,
          reason: "Rescheduled by customer",
        },
      );
      setApt(mapAppointment(data));
      setShowReschedule(false);
      setFeedback({
        type: "success",
        message: "Appointment rescheduled successfully.",
      });
    } catch (err) {
      console.error("Reschedule failed:", err);
      const conflictMsg =
        err.response?.data?.error?.message ||
        err.response?.data?.detail ||
        "That time is not available. Please select another slot.";
      setRescheduleError(conflictMsg);
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50">
        <RoleNavbar />
        <main className="lg:ml-64 min-h-[75vh] flex flex-col items-center justify-center p-6 gap-4">
          <img
            src="/queless.png"
            alt="QueueLess"
            className="h-12 w-auto animate-pulse"
          />
          <p className="text-xs font-medium text-slate-400">
            Loading appointment details...
          </p>
        </main>
      </div>
    );
  }

  if (error || !apt) {
    return (
      <div className="min-h-screen bg-slate-50">
        <RoleNavbar />
        <main className="lg:ml-64 min-h-[75vh] flex flex-col items-center justify-center p-6 text-center">
          <div className="max-w-md w-full bg-white rounded-3xl border border-slate-200 p-8 shadow-sm space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
              <AlertCircle size={24} />
            </div>
            <h2 className="text-lg font-black text-slate-900">
              Appointment Not Found
            </h2>
            <p className="text-xs text-slate-500 leading-relaxed">
              {error || "This booking does not exist in the database."}
            </p>
            <button
              type="button"
              onClick={() => navigate("/customer/appointments")}
              className="btn-primary text-xs px-5 py-2.5 font-semibold"
            >
              Back to Appointments
            </button>
          </div>
        </main>
      </div>
    );
  }

  const isCancelled = ["cancelled", "rejected", "no_show"].includes(apt.status);
  const isCompleted = apt.status === "completed";
  const lockedWithinDeadline = isPastCancelDeadline();
  const canModify = !isCancelled && !isCompleted;

  const statusStyles = isCancelled
    ? "bg-rose-50 text-rose-700 border-rose-200"
    : isCompleted
      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
      : "bg-teal-50 text-teal-700 border-teal-200";

  const statusDot = isCancelled
    ? "bg-rose-500"
    : isCompleted
      ? "bg-emerald-500"
      : "bg-teal-500";

  return (
    <div className="min-h-screen bg-slate-50">
      <RoleNavbar />

      <main className="lg:ml-64 p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => navigate("/customer/appointments")}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-teal-700 transition"
          >
            <ChevronLeft size={18} />
            Back to my appointments
          </button>

          <div className="flex items-center gap-2.5 bg-white border border-slate-200 rounded-2xl px-3.5 py-2 shadow-sm">
            <p className="text-xs text-slate-400 font-semibold">Booking Ref</p>
            <p className="font-mono text-xs font-bold text-slate-800">
              #{String(apt.id).slice(0, 8)}
            </p>
          </div>
        </div>

        <AnimatePresence>
          {feedback && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className={`rounded-2xl border p-4 flex items-center justify-between gap-4 text-xs font-semibold ${
                feedback.type === "success"
                  ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                  : "bg-rose-50 border-rose-200 text-rose-800"
              }`}
            >
              <div className="flex items-center gap-2.5">
                {feedback.type === "success" ? (
                  <CheckCircle2
                    size={18}
                    className="text-emerald-600 shrink-0"
                  />
                ) : (
                  <XCircle size={18} className="text-rose-600 shrink-0" />
                )}
                <p>{feedback.message}</p>
              </div>
              <button
                type="button"
                onClick={() => setFeedback(null)}
                className="text-slate-400 hover:text-slate-700"
                aria-label="Dismiss notification"
              >
                <X size={16} />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="lg:col-span-2 space-y-6"
          >
            <div className="rounded-3xl border border-slate-200 bg-white shadow-sm overflow-hidden">
              <div className="relative h-44 sm:h-52 w-full bg-[#102A43] overflow-hidden">
                <img
                  src={apt.image || FALLBACK_VENUE_IMAGE}
                  alt={apt.org}
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0B1F33]/85 via-[#102A43]/40 to-transparent" />

                <div className="absolute top-4 right-4 flex items-center gap-2 rounded-full bg-white/95 backdrop-blur-sm px-3.5 py-1.5 shadow-sm">
                  <div className={`w-2 h-2 rounded-full ${statusDot}`} />
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-800">
                    {apt.status.replace("_", " ")}
                  </p>
                </div>

                <div className="absolute bottom-5 left-6 right-6 flex flex-wrap items-end justify-between gap-4 text-white">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-teal-300">
                      {apt.service}
                    </p>
                    <h1 className="text-2xl sm:text-3xl font-black mt-1 tracking-tight">
                      {apt.org}
                    </h1>
                    <p className="text-xs text-slate-200 flex items-center gap-1.5 mt-1.5">
                      <MapPin size={14} className="text-teal-300 shrink-0" />
                      {apt.location}
                    </p>
                  </div>

                  {apt.orgId && (
                    <Link
                      to={`/customer/org/${apt.orgId}`}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/20 px-3.5 py-2 text-xs font-bold text-white transition"
                    >
                      View Venue
                      <ArrowUpRight size={14} />
                    </Link>
                  )}
                </div>
              </div>

              <div className="p-6 space-y-5">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-black text-slate-900">
                    Appointment Schedule
                  </p>
                  <div
                    className={`inline-flex items-center gap-2 px-3 py-1 rounded-full border text-[11px] font-bold uppercase tracking-wider ${statusStyles}`}
                  >
                    <div className={`w-1.5 h-1.5 rounded-full ${statusDot}`} />
                    <p>{apt.status.replace("_", " ")}</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 space-y-1.5">
                    <p className="text-slate-400 uppercase text-[10px] font-bold tracking-wider">
                      Assigned Specialist
                    </p>
                    <p className="font-bold text-slate-900 flex items-center gap-2 text-sm">
                      <User size={15} className="text-teal-600 shrink-0" />
                      {apt.worker}
                    </p>
                  </div>

                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 space-y-1.5">
                    <p className="text-slate-400 uppercase text-[10px] font-bold tracking-wider">
                      Scheduled Time
                    </p>
                    <p className="font-bold text-slate-900 flex items-center gap-2 text-sm">
                      <Clock size={15} className="text-teal-600 shrink-0" />
                      {apt.date} at {apt.time}
                    </p>
                  </div>

                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 space-y-1.5">
                    <p className="text-slate-400 uppercase text-[10px] font-bold tracking-wider">
                      Estimated Session
                    </p>
                    <p className="font-bold text-slate-900 flex items-center gap-2 text-sm">
                      <Sparkles size={15} className="text-teal-600 shrink-0" />
                      {apt.duration} Minutes
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm flex items-start gap-4">
              <div className="w-10 h-10 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center shrink-0">
                <ShieldCheck size={20} />
              </div>
              <div className="space-y-1 text-xs text-slate-600 leading-relaxed">
                <p className="text-slate-900 font-bold text-sm">
                  Free Cancellation Policy
                </p>
                <p>
                  You can reschedule or cancel this reservation without penalty
                  up to 2 hours before your appointment. Please arrive 10
                  minutes prior to {apt.time}.
                </p>
              </div>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.05 }}
            className="space-y-6 lg:sticky lg:top-8"
          >
            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <h3 className="text-sm font-black text-slate-900">
                  Payment Summary
                </h3>
              </div>

              <div className="space-y-3.5 text-xs">
                <div className="flex items-center justify-between text-slate-600">
                  <p>Payment Method</p>
                  <div className="font-bold text-slate-900 flex items-center gap-1.5">
                    <Banknote size={15} className="text-emerald-600" />
                    <p>Pay at Venue</p>
                  </div>
                </div>

                <div className="flex items-center justify-between text-slate-600">
                  <p>Payment Status</p>
                  <div
                    className={`font-bold px-2.5 py-1 rounded-full text-[10px] uppercase tracking-wider ${
                      isCompleted
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-amber-50 text-amber-700"
                    }`}
                  >
                    <p>{isCompleted ? "Paid at Venue" : "Due Upon Arrival"}</p>
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-100 flex items-baseline justify-between">
                  <p className="font-bold text-slate-900 text-sm">Total Fee</p>
                  <p className="text-2xl font-black text-teal-600">
                    {formatNaira(apt.price)}
                  </p>
                </div>
              </div>

              {canModify && (
                <div className="space-y-2.5 pt-4 border-t border-slate-100">
                  <button
                    type="button"
                    disabled={lockedWithinDeadline}
                    onClick={() => {
                      setRescheduleError(null);
                      setShowReschedule(true);
                    }}
                    className="w-full py-3 px-4 rounded-xl text-xs font-bold border border-slate-200 text-slate-700 hover:bg-slate-50 hover:border-teal-300 disabled:opacity-50 transition flex items-center justify-center gap-2"
                  >
                    <Calendar size={15} className="text-teal-600" />
                    Reschedule Appointment
                  </button>

                  <button
                    type="button"
                    disabled={actionLoading || lockedWithinDeadline}
                    onClick={() => setShowCancelModal(true)}
                    className={`w-full py-3 px-4 rounded-xl text-xs font-bold transition ${
                      lockedWithinDeadline
                        ? "bg-slate-100 text-slate-400 cursor-not-allowed border border-slate-200"
                        : "bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200"
                    }`}
                  >
                    {actionLoading
                      ? "Cancelling..."
                      : lockedWithinDeadline
                        ? "Cancellation Locked (< 2 Hours)"
                        : "Cancel Reservation (Free)"}
                  </button>
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm flex items-center justify-between gap-4 text-xs">
              <div className="space-y-0.5 min-w-0">
                <p className="font-bold text-slate-900 truncate">{apt.org}</p>
                <p className="text-slate-500">{apt.phone}</p>
              </div>
              <a
                href={`tel:${apt.phone}`}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 text-slate-700 font-bold hover:bg-teal-50 hover:text-teal-700 transition shrink-0"
              >
                <Phone size={14} />
                Call
              </a>
            </div>
          </motion.div>
        </div>
      </main>

      {/* Reschedule Modal */}
      <AnimatePresence>
        {showReschedule && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/45 backdrop-blur-sm"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              className="rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl space-y-5 max-w-lg w-full max-h-[90vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <Calendar size={17} className="text-teal-600" />
                  <h3 className="font-black text-slate-900 text-sm">
                    Reschedule Appointment
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowReschedule(false)}
                  className="text-slate-400 hover:text-slate-700 transition"
                  aria-label="Close modal"
                >
                  <X size={18} />
                </button>
              </div>

              {rescheduleError && (
                <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold leading-relaxed flex items-start gap-2">
                  <AlertCircle
                    size={15}
                    className="text-rose-600 shrink-0 mt-0.5"
                  />
                  <p>{rescheduleError}</p>
                </div>
              )}

              <form onSubmit={handleReschedule} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Select New Date
                  </label>
                  <input
                    type="date"
                    required
                    min={new Date().toISOString().split("T")[0]}
                    value={newDate}
                    onChange={(e) => setNewDate(e.target.value)}
                    className="input"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-2">
                    Available Slots on {newDate}
                  </label>
                  {loadingSlots ? (
                    <p className="text-xs text-slate-400 py-4 text-center">
                      Loading open slots...
                    </p>
                  ) : rescheduleSlots.length > 0 ? (
                    <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-48 overflow-y-auto">
                      {rescheduleSlots.map((slot) => {
                        const active = selectedSlotStart === slot.start;
                        return (
                          <button
                            key={slot.start}
                            type="button"
                            onClick={() => setSelectedSlotStart(slot.start)}
                            className={`p-2.5 rounded-xl text-xs font-bold border transition ${
                              active
                                ? "bg-teal-600 text-white border-teal-600"
                                : "bg-white border-slate-200 text-slate-700 hover:border-teal-400"
                            }`}
                          >
                            {formatSlotTime(slot.start)}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500 py-4 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200">
                      No open slots available on {newDate}.
                    </p>
                  )}
                </div>

                <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setShowReschedule(false)}
                    className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={actionLoading || !selectedSlotStart}
                    className="btn-primary px-5 py-2.5 rounded-xl text-xs font-bold disabled:opacity-50"
                  >
                    {actionLoading ? "Updating..." : "Confirm New Time"}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Cancel Modal */}
      <AnimatePresence>
        {showCancelModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/45 backdrop-blur-sm"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              className="rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl space-y-5 max-w-md w-full"
            >
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                  <AlertCircle size={20} />
                </div>
                <div className="space-y-1">
                  <h3 className="font-black text-slate-900 text-sm">
                    Cancel Appointment?
                  </h3>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Are you sure you want to cancel this reservation with{" "}
                    {apt.org}?
                  </p>
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowCancelModal(false)}
                  className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition"
                >
                  Keep Appointment
                </button>
                <button
                  type="button"
                  disabled={actionLoading}
                  onClick={handleCancelConfirm}
                  className="px-5 py-2.5 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white transition"
                >
                  {actionLoading ? "Cancelling..." : "Yes, Cancel"}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
