import { useState, useEffect, useCallback } from "react";
import {
  useParams,
  useSearchParams,
  useNavigate,
  Link,
} from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import RoleNavbar from "../../components/layout/RoleNavbar";
import api from "../../api/client";
import {
  ChevronLeft,
  Calendar,
  Clock,
  Sparkles,
  MapPin,
  CheckCircle2,
  Check,
  ArrowRight,
  AlertCircle,
  Banknote,
  ShieldCheck,
  User,
} from "lucide-react";

const FALLBACK_VENUE_IMAGE =
  "https://images.unsplash.com/photo-1521791136064-7986c2920216?auto=format&fit=crop&w=1400&q=80";

const STEPS = [
  { id: 0, label: "Service & Specialist" },
  { id: 1, label: "Date & Time" },
  { id: 2, label: "Review & Confirm" },
];

function getLocalToday() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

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

export default function BookFlow() {
  const { orgId } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();

  const serviceIdParam = params.get("service");

  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const [org, setOrg] = useState(null);
  const [services, setServices] = useState([]);
  const [workers, setWorkers] = useState([]);
  const [availableSlots, setAvailableSlots] = useState([]);

  const [selectedServiceId, setSelectedServiceId] = useState(
    serviceIdParam || null,
  );
  const [selectedWorkerId, setSelectedWorkerId] = useState("");
  const [date, setDate] = useState(getLocalToday);
  const [selectedSlot, setSelectedSlot] = useState(null);
  const [notes, setNotes] = useState("");

  const formatNaira = (amt) =>
    new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency: "NGN",
      maximumFractionDigits: 0,
    }).format(amt || 0);

  useEffect(() => {
    if (!orgId || orgId === "undefined") {
      setError("Invalid organization selected.");
      setLoading(false);
      return;
    }

    async function initBooking() {
      setLoading(true);
      setError(null);
      try {
        const [orgRes, svcRes] = await Promise.allSettled([
          api.get(`/api/v1/organizations/${orgId}/`),
          api.get(`/api/v1/services/?organization=${orgId}`),
        ]);

        if (orgRes.status === "fulfilled") {
          const orgData = orgRes.value.data;
          setOrg(orgData);
          if (Array.isArray(orgData.workers)) {
            setWorkers(orgData.workers);
          }
          if (
            (!svcRes || svcRes.status !== "fulfilled") &&
            Array.isArray(orgData.services)
          ) {
            setServices(orgData.services);
            if (!serviceIdParam && orgData.services.length > 0) {
              setSelectedServiceId(orgData.services[0].id);
            }
          }
        }

        if (svcRes.status === "fulfilled") {
          const list = Array.isArray(svcRes.value.data)
            ? svcRes.value.data
            : svcRes.value.data?.results || [];
          setServices(list);
          if (!serviceIdParam && list.length > 0) {
            setSelectedServiceId(list[0].id);
          }
        }
      } catch (err) {
        console.error("Error loading booking data:", err);
        setError("Could not load booking choices from server.");
      } finally {
        setLoading(false);
      }
    }
    initBooking();
  }, [orgId, serviceIdParam]);

  const selectedService =
    services.find((s) => String(s.id) === String(selectedServiceId)) ||
    services[0];
  const selectedWorker = workers.find(
    (w) => String(w.id) === String(selectedWorkerId),
  );
  const workerFee = Number(org?.worker_selection_fee || 0);
  const appliedWorkerFee = selectedWorkerId ? workerFee : 0;
  const totalDue = Number(selectedService?.price || 0) + appliedWorkerFee;
  // Fetch genuinely open slots from Django availability engine
  const fetchOpenSlots = useCallback(async () => {
    if (!selectedService?.id || !date) return;
    setLoadingSlots(true);
    try {
      const workerParam = selectedWorkerId ? `&worker=${selectedWorkerId}` : "";
      const { data } = await api.get(
        `/api/v1/services/${selectedService.id}/availability/?date=${date}${workerParam}`,
      );
      setAvailableSlots(Array.isArray(data?.slots) ? data.slots : []);
    } catch (err) {
      console.error("Failed to fetch availability:", err);
      setAvailableSlots([]);
    } finally {
      setLoadingSlots(false);
    }
  }, [selectedService?.id, date, selectedWorkerId]);

  useEffect(() => {
    fetchOpenSlots();
  }, [fetchOpenSlots]);

  const handleConfirmBooking = async () => {
    if (!selectedSlot?.start || !selectedService?.id) {
      setError("Please select an available time slot.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const payload = {
        service: selectedService.id,
        start_at: selectedSlot.start,
        notes: notes.trim(),
      };
      if (selectedWorkerId) {
        payload.worker = Number(selectedWorkerId);
      }
      if (chosenWorkerId) {
        payload.worker = Number(chosenWorkerId);
      }

      await api.post("/api/v1/appointments/", payload);
      setStep(3);
    } catch (err) {
      console.error("Booking post failed:", err);
      const detail =
        err.response?.data?.error?.message ||
        err.response?.data?.detail ||
        "That time is no longer available. Please choose another slot.";
      setError(detail);
      setSelectedSlot(null);
      fetchOpenSlots();
    } finally {
      setSubmitting(false);
    }
  };

  const next = () => {
    setError(null);
    setStep((s) => s + 1);
  };

  const back = () => {
    setError(null);
    if (step === 0) navigate(-1);
    else setStep((s) => s - 1);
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
            Loading booking calendar...
          </p>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <RoleNavbar />

      <main className="lg:ml-64 p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <button
            type="button"
            onClick={back}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-teal-700 transition"
          >
            <ChevronLeft size={16} />
            Back
          </button>

          {step < 3 && (
            <div className="flex items-center gap-2 sm:gap-3">
              {STEPS.map((s, idx) => {
                const done = step > s.id;
                const active = step === s.id;
                return (
                  <div
                    key={s.id}
                    className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-bold border transition ${
                      done
                        ? "bg-teal-50 border-teal-200 text-teal-700"
                        : active
                          ? "bg-[#102A43] border-[#102A43] text-white shadow-sm"
                          : "bg-white border-slate-200 text-slate-400"
                    }`}
                  >
                    {done ? <Check size={13} /> : <p>{idx + 1}.</p>}
                    <p className="hidden sm:block">{s.label}</p>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {step < 3 && org && (
          <div className="relative rounded-3xl overflow-hidden bg-[#102A43] text-white shadow-sm border border-slate-200 h-32 sm:h-36">
            <img
              src={
                org.image ||
                org.cover_url ||
                org.logo_url ||
                FALLBACK_VENUE_IMAGE
              }
              alt={org.name}
              className="absolute inset-0 w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#0B1F33]/90 via-[#102A43]/75 to-[#102A43]/40" />
            <div className="relative z-10 h-full p-6 flex items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-teal-300">
                  {org.category || "Book Appointment"}
                </p>
                <h1 className="text-xl sm:text-2xl font-black tracking-tight">
                  {org.name}
                </h1>
                <p className="text-xs text-slate-200 flex items-center gap-1.5">
                  <MapPin size={13} className="text-teal-300 shrink-0" />
                  {org.location || org.address || "Verified QueueLess Partner"}
                </p>
              </div>
            </div>
          </div>
        )}

        {error && (
          <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900 font-semibold flex items-center gap-2.5">
            <AlertCircle size={16} className="text-amber-600 shrink-0" />
            <p>{error}</p>
          </div>
        )}

        {step === 3 ? (
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="max-w-xl mx-auto text-center py-8 space-y-6"
          >
            <div className="w-16 h-16 rounded-3xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto shadow-sm">
              <CheckCircle2 size={34} />
            </div>

            <div className="space-y-2">
              <h1 className="text-3xl font-black text-slate-900 tracking-tight">
                Booking Confirmed
              </h1>
              <p className="text-xs text-slate-500 max-w-sm mx-auto leading-relaxed">
                Your appointment is locked in with zero overlapping. Payment is
                completed in person upon arrival.
              </p>
            </div>

            <div className="rounded-3xl p-6 border border-slate-200 bg-white shadow-sm text-left text-xs space-y-4">
              <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                <div className="space-y-1">
                  <p className="font-black text-slate-900 text-base">
                    {selectedService?.name}
                  </p>
                  <p className="text-slate-500">
                    Specialist:{" "}
                    {selectedWorker?.name ||
                      selectedWorker?.full_name ||
                      "Assigned Specialist"}
                  </p>
                </div>
                <div className="px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 font-bold">
                  <p>Confirmed</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-slate-600">
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100 space-y-1">
                  <p className="text-slate-400 uppercase text-[10px] font-bold tracking-wider">
                    Scheduled Slot
                  </p>
                  <p className="font-bold text-slate-900">
                    {date} at {formatSlotTime(selectedSlot?.start)}
                  </p>
                </div>
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100 space-y-1">
                  <p className="text-slate-400 uppercase text-[10px] font-bold tracking-wider">
                    Payment Method
                  </p>
                  <div className="font-bold text-emerald-700 flex items-center gap-1.5">
                    <Banknote size={14} />
                    <p>Pay at Venue</p>
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
                <p className="text-slate-500 font-medium">
                  Amount Due Upon Arrival
                </p>
                <p className="text-xl font-black text-teal-600">
                  {formatNaira(selectedService?.price)}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-3 justify-center pt-2">
              <Link
                to="/customer/appointments"
                className="btn-primary text-xs px-6 py-3 rounded-xl font-bold shadow-sm"
              >
                My Appointments
              </Link>
              <Link
                to="/customer"
                className="rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs px-6 py-3 font-bold shadow-sm transition"
              >
                Return to Home
              </Link>
            </div>
          </motion.div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
            <div className="lg:col-span-2">
              <AnimatePresence mode="wait">
                {step === 0 && (
                  <motion.div
                    key="step-0"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.25 }}
                    className="rounded-3xl p-6 border border-slate-200 bg-white shadow-sm space-y-6"
                  >
                    {services.length > 0 && (
                      <div className="space-y-3">
                        <div>
                          <h2 className="text-lg font-black text-slate-900">
                            Select Service
                          </h2>
                          <p className="text-xs text-slate-500 mt-0.5">
                            Choose the service you would like to book.
                          </p>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {services.map((svc) => {
                            const active =
                              String(svc.id) === String(selectedService?.id);
                            return (
                              <button
                                key={svc.id}
                                type="button"
                                onClick={() => {
                                  setSelectedServiceId(svc.id);
                                  setSelectedSlot(null);
                                }}
                                className={`text-left p-4 rounded-2xl border transition flex items-start justify-between gap-3 ${
                                  active
                                    ? "border-teal-500 ring-2 ring-teal-500/20 bg-teal-50/40"
                                    : "border-slate-200 bg-white hover:border-teal-300"
                                }`}
                              >
                                <div className="space-y-1 min-w-0">
                                  <p className="font-bold text-slate-900 text-sm truncate">
                                    {svc.name}
                                  </p>
                                  <p className="text-xs text-slate-500">
                                    {svc.duration || svc.duration_minutes || 45}{" "}
                                    mins
                                  </p>
                                </div>
                                <p className="text-sm font-black text-teal-600 shrink-0">
                                  {formatNaira(svc.price)}
                                </p>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <div className="space-y-3 pt-2 border-t border-slate-100">
                      <div>
                        <h2 className="text-lg font-black text-slate-900">
                          Choose Specialist
                        </h2>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Select a specific specialist or any available team
                          member.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedWorkerId("");
                            setSelectedSlot(null);
                          }}
                          className={`text-left p-4 rounded-2xl border transition flex items-center gap-3 ${
                            selectedWorkerId === ""
                              ? "border-teal-500 ring-2 ring-teal-500/20 bg-teal-50/40"
                              : "border-slate-200 bg-white hover:border-teal-300"
                          }`}
                        >
                          <div className="w-10 h-10 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
                            <Sparkles size={18} />
                          </div>
                          <div className="min-w-0">
                            <p className="font-bold text-slate-900 text-sm">
                              Any Available Specialist
                            </p>
                            <p className="text-xs text-slate-500 mt-0.5">
                              Shows the most open time slots
                            </p>
                            {workerFee > 0 && (
                              <p className="text-[11px] font-bold text-teal-700 mt-0.5">
                                +{formatNaira(workerFee)} specialist choice fee
                              </p>
                            )}
                          </div>
                        </button>

                        {workers.map((w) => {
                          const active =
                            String(selectedWorkerId) === String(w.id);
                          return (
                            <button
                              key={w.id}
                              type="button"
                              onClick={() => {
                                setSelectedWorkerId(w.id);
                                setSelectedSlot(null);
                              }}
                              className={`text-left p-4 rounded-2xl border transition flex items-center gap-3 ${
                                active
                                  ? "border-teal-500 ring-2 ring-teal-500/20 bg-teal-50/40"
                                  : "border-slate-200 bg-white hover:border-teal-300"
                              }`}
                            >
                              <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center shrink-0 overflow-hidden">
                                {w.photo_url ? (
                                  <img
                                    src={w.photo_url}
                                    alt={w.name}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <User size={18} />
                                )}
                              </div>
                              <div className="min-w-0">
                                <p className="font-bold text-slate-900 text-sm truncate">
                                  {w.name || w.full_name}
                                </p>
                                <p className="text-xs text-slate-500 mt-0.5 truncate">
                                  {w.role_title || "Specialist"}
                                </p>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex justify-end pt-3 border-t border-slate-100">
                      <button
                        type="button"
                        disabled={!selectedService}
                        onClick={next}
                        className="btn-primary text-xs px-6 py-3 rounded-xl font-bold inline-flex items-center gap-2 shadow-sm disabled:opacity-50"
                      >
                        Next: Choose Available Slot
                        <ArrowRight size={14} />
                      </button>
                    </div>
                  </motion.div>
                )}

                {step === 1 && (
                  <motion.div
                    key="step-1"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.25 }}
                    className="rounded-3xl p-6 border border-slate-200 bg-white shadow-sm space-y-6"
                  >
                    <div>
                      <h2 className="text-lg font-black text-slate-900">
                        Select Date & Open Time
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Only unbooked slots within the organization's schedule
                        are shown.
                      </p>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        Appointment Date
                      </label>
                      <div className="relative w-full sm:w-64">
                        <Calendar
                          size={15}
                          className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                        />
                        <input
                          type="date"
                          required
                          min={getLocalToday()}
                          value={date}
                          onChange={(e) => {
                            setDate(e.target.value);
                            setSelectedSlot(null);
                          }}
                          className="input pl-10"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-2.5">
                        Open Time Slots on {date}
                      </label>

                      {loadingSlots ? (
                        <div className="py-8 text-center text-xs text-slate-400">
                          Checking live specialist availability...
                        </div>
                      ) : availableSlots.length > 0 ? (
                        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
                          {availableSlots.map((slot) => {
                            const isSelected =
                              selectedSlot?.start === slot.start;
                            return (
                              <button
                                key={slot.start}
                                type="button"
                                onClick={() => setSelectedSlot(slot)}
                                className={`p-3 rounded-2xl text-xs font-bold transition flex flex-col items-center justify-center border ${
                                  isSelected
                                    ? "bg-teal-600 text-white border-teal-600 shadow-sm"
                                    : "bg-white border-slate-200 text-slate-800 hover:border-teal-400 hover:bg-slate-50"
                                }`}
                              >
                                <p>{formatSlotTime(slot.start)}</p>
                                <p
                                  className={`text-[10px] mt-0.5 font-medium ${
                                    isSelected
                                      ? "text-teal-100"
                                      : "text-slate-400"
                                  }`}
                                >
                                  {isSelected ? "Selected" : "Available"}
                                </p>
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="p-6 rounded-2xl bg-slate-50 border border-dashed border-slate-200 text-center text-xs text-slate-500">
                          No open slots available on {date}. The business may be
                          closed, fully booked, or needs opening hours &
                          specialists configured.
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-between pt-4 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={back}
                        className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition"
                      >
                        Back
                      </button>
                      <button
                        type="button"
                        onClick={next}
                        disabled={!date || !selectedSlot}
                        className="btn-primary text-xs px-6 py-3 rounded-xl font-bold inline-flex items-center gap-2 shadow-sm disabled:opacity-50"
                      >
                        Next: Review
                        <ArrowRight size={14} />
                      </button>
                    </div>
                  </motion.div>
                )}

                {step === 2 && (
                  <motion.div
                    key="step-2"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.25 }}
                    className="rounded-3xl p-6 border border-slate-200 bg-white shadow-sm space-y-6"
                  >
                    <div>
                      <h2 className="text-lg font-black text-slate-900">
                        Review Booking Details
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Confirm your reservation details before locking in your
                        slot.
                      </p>
                    </div>

                    <div className="space-y-3 text-xs">
                      <div className="flex items-center justify-between py-2.5 border-b border-slate-100">
                        <p className="text-slate-500">Service</p>
                        <p className="font-bold text-slate-900">
                          {selectedService?.name}
                        </p>
                      </div>
                      <div className="flex items-center justify-between py-2.5 border-b border-slate-100">
                        <p className="text-slate-500">Specialist</p>
                        <p className="font-bold text-slate-900">
                          {selectedWorker?.name ||
                            selectedWorker?.full_name ||
                            "Any Available Specialist"}
                        </p>
                      </div>
                      <div className="flex items-center justify-between py-2.5 border-b border-slate-100">
                        <p className="text-slate-500">Reserved Slot</p>
                        <p className="font-bold text-slate-900">
                          {date} at {formatSlotTime(selectedSlot?.start)}
                        </p>
                      </div>
                    </div>

                    <label className="block text-xs font-bold text-slate-700">
                      Notes for Specialist (Optional)
                      <textarea
                        rows={2}
                        className="input mt-1.5 py-2 text-sm"
                        placeholder="Any preferences or special requests..."
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                      />
                    </label>

                    <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-start gap-3">
                      <Banknote
                        size={20}
                        className="text-emerald-600 shrink-0 mt-0.5"
                      />
                      <div className="text-xs text-emerald-900 leading-relaxed space-y-0.5">
                        <p className="font-bold">Pay At The Venue</p>
                        <p>
                          Payment will be collected directly upon your arrival
                          via POS, Cash, or Transfer.
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={back}
                        className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition"
                      >
                        Back
                      </button>
                      <button
                        type="button"
                        onClick={handleConfirmBooking}
                        disabled={submitting}
                        className="btn-primary text-xs px-6 py-3 rounded-xl font-bold shadow-sm"
                      >
                        {submitting
                          ? "Locking in slot..."
                          : "Confirm Reservation"}
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Sidebar Summary */}
            <div className="rounded-3xl p-6 border border-slate-200 bg-white shadow-sm space-y-5 lg:sticky lg:top-8">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <h3 className="text-sm font-black text-slate-900">
                  Booking Summary
                </h3>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs text-teal-600 font-bold">
                  <Sparkles size={13} />
                  <p>{selectedService?.name || "Service"}</p>
                </div>
                <div className="flex items-center gap-1.5 text-xs text-slate-500">
                  <Clock size={13} />
                  <p>
                    Duration:{" "}
                    {selectedService?.duration ||
                      selectedService?.duration_minutes ||
                      45}{" "}
                    mins
                  </p>
                </div>
                {selectedSlot && (
                  <div className="flex items-center gap-1.5 text-xs text-slate-600 font-semibold pt-1">
                    <Calendar size={13} className="text-teal-600" />
                    <p>
                      {date} at {formatSlotTime(selectedSlot.start)}
                    </p>
                  </div>
                )}
              </div>

              <div className="pt-4 border-t border-slate-100 space-y-2.5 text-xs">
                <div className="flex justify-between text-slate-500">
                  <p>Service Total</p>
                  <p className="font-bold text-slate-900">
                    {formatNaira(selectedService?.price)}
                  </p>
                </div>
                {appliedWorkerFee > 0 && (
                  <div className="flex justify-between text-slate-500">
                    <p>Specialist Selection Fee</p>
                    <p className="font-bold text-slate-900">
                      {formatNaira(appliedWorkerFee)}
                    </p>
                  </div>
                )}
                <div className="flex justify-between text-slate-500">
                  <p>Online Booking Fee</p>
                  <p className="font-bold text-emerald-600 font-mono">₦0.00</p>
                </div>
                <div className="pt-3 border-t border-slate-100 flex justify-between items-baseline">
                  <p className="font-bold text-slate-900 text-sm">
                    Due at Venue
                  </p>
                  <p className="text-xl font-black text-teal-600">
                    {formatNaira(selectedService?.price)}
                  </p>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center gap-2 text-[11px] text-slate-500">
                <ShieldCheck size={16} className="text-emerald-600 shrink-0" />
                <p>Free cancellation up to 2 hours before start time.</p>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
