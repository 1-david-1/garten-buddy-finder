"use client";

import { ContractNotice } from "@/components/contract-notice";
import { motion, useReducedMotion, AnimatePresence, type Variants } from "framer-motion";
import { useState, useRef, useEffect } from "react";
import {
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Star,
  MapPin,
  Calendar,
  Clock,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { parseEuroToCents } from "@/lib/money";
import { SERVICE_TYPES } from "@/lib/service-types";
import { RememberAddress, useJobAddress } from "@/components/booking/saved-address";
import { addressExample, checkFreiburgAddress } from "@/lib/address-rules";
import { GIG_DISTRICTS, type GigDistrict } from "@/lib/gig-location";
import { berlinDayFrom, berlinInputToIso } from "@/lib/berlin-time";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useI18n } from "@/lib/i18n";

interface Helper {
  id: string;
  name: string;
  title: string;
  location: string;
  rating: number;
  reviewCount: number;
  imageUrl: string;
  hourlyRate: number; // in cents
}

interface TimeSlot {
  time: string;
  available: boolean;
}

interface DaySchedule {
  date: string;
  dayName: string;
  dayNumber: number;
  slots: TimeSlot[];
  hasAvailability: boolean;
}

interface BookableServiceOption {
  listingId: string;
  title: string;
  serviceType: string;
  priceCents: number;
}

interface BookingSchedulerProps {
  helper?: Helper;
  /** Buchbare Angebote des Helfers (echte Leistungen und Preise). Ohne Angebote: freie Anfrage mit eigenem Budget. */
  services?: BookableServiceOption[];
  weekSchedule?: DaySchedule[];
  onBookingRequest?: (data: BookingData) => void;
  onWeekChange?: (direction: "prev" | "next") => void;
  enableAnimations?: boolean;
  className?: string;
}

interface BookingData {
  helperId: string;
  scheduledAt: string; // ISO 8601
  serviceType: string;
  address: string;
  /** Öffentliche Ortsangabe (Stadtteil); die genaue Adresse sieht der Helfer erst nach der Annahme */
  district?: string;
  budgetCents: number;
  /** Gebuchtes Angebot des Helfers: Preis und Leistung kommen dann vom Angebot */
  listingId?: string;
  /** Aufrufen, sobald die Buchung geklappt hat: merkt die Adresse, falls angekreuzt */
  onBooked: () => void;
}

const defaultHelper: Helper = {
  id: "1",
  name: "Max Mustermann",
  title: "app.bookingScheduler.gardenHelper",
  location: "Berlin-Mitte",
  rating: 4.8,
  reviewCount: 12,
  imageUrl: "",
  hourlyRate: 2500, // €25
};

/** Interne Werte (value) werden an den Server geschickt, nur das Label wird angezeigt. */

const STANDARD_SLOT_TIMES = ["09:00", "10:00", "11:00", "13:00", "14:00", "15:00", "16:00"];
const WEEKDAY_NAMES = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];

/**
 * Es gibt aktuell keine echte Verfügbarkeits-Tabelle pro Helfer in der
 * Datenbank - diese Slots sind ein generischer Platzhalter, ABER die Daten
 * selbst sind reale Kalendertage (nicht "Aug 17" fest verdrahtet), damit
 * daraus ein gültiges scheduled_at gebaut werden kann.
 */
function buildWeek(weekOffset: number): DaySchedule[] {
  const days: DaySchedule[] = [];
  for (let i = 0; i < 6; i++) {
    // Deutsche Ortszeit: "heute" ist der Tag in Deutschland, unabhängig von Rechner und Server
    const d = berlinDayFrom(new Date(), weekOffset + i);
    const isToday = weekOffset === 0 && i === 0;
    days.push({
      date: d.key,
      dayName: isToday ? "Heute" : WEEKDAY_NAMES[d.isoWeekday % 7],
      dayNumber: d.day,
      hasAvailability: d.isoWeekday !== 7, // sonntags standardmäßig frei
      slots: STANDARD_SLOT_TIMES.map((time) => ({ time, available: true })),
    });
  }
  return days;
}

function formatDayLabel(iso: string, intl: string): string {
  const d = new Date(`${iso}T00:00:00`);
  return d.toLocaleDateString(intl, { day: "2-digit", month: "2-digit" });
}

export function BookingScheduler({
  helper = defaultHelper,
  services,
  weekSchedule,
  onBookingRequest,
  onWeekChange,
  enableAnimations = false,
  className,
}: BookingSchedulerProps) {
  const { t, tm, intl } = useI18n();
  const [selectedLocation, setSelectedLocation] = useState("");
  const [isLocationDropdownOpen, setIsLocationDropdownOpen] = useState(false);
  const [weekOffset, setWeekOffset] = useState(0);
  const [showConfirmationView, setShowConfirmationView] = useState(false);
  const [selectedTimeSlot, setSelectedTimeSlot] = useState<{
    day: string;
    time: string;
    dayName: string;
  } | null>(null);
  const [serviceType, setServiceType] = useState("");
  const { place, setPlace, remember, rememberIfWanted } = useJobAddress({ singleLine: true });
  const { address, district } = place;
  const [budget, setBudget] = useState("");
  const [listingId, setListingId] = useState<string | null>(null);
  const hasServices = !!services && services.length > 0;
  const serviceLabel = listingId
    ? (services?.find((x) => x.listingId === listingId)?.title ?? "")
    : (tm(SERVICE_TYPES.find((x) => x.value === serviceType)?.label) ?? "");
  const shouldReduceMotion = useReducedMotion();
  const shouldAnimate = enableAnimations && !shouldReduceMotion;
  const rootRef = useRef<HTMLDivElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const schedule = weekSchedule || buildWeek(weekOffset);
  const weekRange =
    schedule.length > 0
      ? `${formatDayLabel(schedule[0].date, intl)} - ${formatDayLabel(schedule[schedule.length - 1].date, intl)}`
      : "";

  const handleWeekChange = (direction: "prev" | "next") => {
    if (onWeekChange) {
      onWeekChange(direction);
    } else {
      setWeekOffset((offset) => offset + (direction === "next" ? 6 : -6));
    }
  };

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsLocationDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Close dropdown on escape key
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsLocationDropdownOpen(false);
    };
    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, []);

  const handleTimeSlotClick = (day: string, time: string) => {
    const dayInfo = schedule.find((d) => d.date === day);
    setSelectedTimeSlot({ day, time, dayName: dayInfo?.dayName || day });
    setShowConfirmationView(true);
    // Die Bestätigung liegt oben im Fenster; wer unten eine Uhrzeit antippt, soll sie sofort sehen.
    rootRef.current?.scrollIntoView({ block: "start" });
  };

  const handleBackToMain = () => {
    setShowConfirmationView(false);
    setSelectedTimeSlot(null);
  };

  // Adresse: nur Freiburg, Straße + Hausnummer. Fehlt die PLZ, nimmt der Server sie aus dem Profil.
  const addressIssues = address.trim()
    ? checkFreiburgAddress(address, null).issues.filter((i) => i.code !== "plz_missing")
    : [];

  const budgetCents = parseEuroToCents(budget);
  const missing = [
    !serviceType && t("app.bookingScheduler.service"),
    (!address || addressIssues.length > 0) && t("app.bookingScheduler.address"),
    !district && t("app.bookingScheduler.district"),
    !budgetCents && t("app.bookingScheduler.price"),
  ].filter(Boolean);

  const handleConfirmBooking = () => {
    if (!selectedTimeSlot || !serviceType || !address || !district || !budgetCents || addressIssues.length > 0) return;

    const scheduledAt = berlinInputToIso(`${selectedTimeSlot.day}T${selectedTimeSlot.time}`);
    if (!scheduledAt) return;

    onBookingRequest?.({
      helperId: helper.id,
      scheduledAt,
      serviceType,
      address,
      district,
      budgetCents,
      ...(listingId ? { listingId } : {}),
      onBooked: rememberIfWanted,
    });
  };

  const containerVariants: Variants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: { staggerChildren: 0.08, delayChildren: 0.1 },
    },
  };

  const itemVariants: Variants = {
    hidden: { opacity: 0, x: -25, scale: 0.95 },
    visible: {
      opacity: 1,
      x: 0,
      scale: 1,
      transition: { type: "spring", stiffness: 400, damping: 28 },
    },
  };

  const formatPrice = (cents: number) =>
    (cents / 100).toLocaleString(intl, { style: "currency", currency: "EUR" });

  return (
    <motion.div
      ref={rootRef}
      variants={shouldAnimate ? containerVariants : {}}
      initial={shouldAnimate ? "hidden" : "visible"}
      animate="visible"
      className={cn(
        "relative overflow-hidden rounded-xl border border-border bg-card",
        className,
      )}
    >
      <motion.div
        initial={false}
        animate={{
          y: showConfirmationView ? "-20px" : "0px",
          opacity: showConfirmationView ? 0.3 : 1,
          scale: showConfirmationView ? 0.95 : 1,
        }}
        transition={{ type: "spring", stiffness: 300, damping: 30 }}
        className="w-full"
      >
        {/* Helper Profile Header */}
        <motion.div variants={shouldAnimate ? itemVariants : {}} className="p-4 pb-4 sm:p-6 sm:pb-4">
          <div className="flex items-start justify-between gap-6">
            <motion.div whileHover={shouldAnimate ? { scale: 1.05 } : {}} className="flex-shrink-0">
              {helper.imageUrl ? (
                <img
                  src={helper.imageUrl}
                  alt={helper.name}
                  className="w-16 h-16 rounded-lg object-cover"
                />
              ) : (
                <div
                  aria-hidden
                  className="w-16 h-16 rounded-lg bg-primary/15 text-primary flex items-center justify-center text-2xl font-semibold"
                >
                  {helper.name.trim().charAt(0).toUpperCase() || "?"}
                </div>
              )}
            </motion.div>

            <div className="flex-1 min-w-0 space-y-2">
              <h2 className="text-xl font-semibold text-foreground">{helper.name}</h2>
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <div className="flex items-center gap-1">
                  <Star className="w-4 h-4 fill-star text-star" />
                  <span className="font-medium">{helper.rating}</span>
                  <span>
                    {t("app.bookingScheduler.reviews", { reviewCount: helper.reviewCount })}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-1 text-sm text-muted-foreground">
                <MapPin className="w-4 h-4" />
                <span>{helper.location}</span>
              </div>
            </div>

            {helper.hourlyRate > 0 && (
              <motion.div
                initial={shouldAnimate ? { opacity: 0, scale: 0.8 } : {}}
                animate={shouldAnimate ? { opacity: 1, scale: 1 } : {}}
                className="text-right flex-shrink-0"
              >
                <p className="text-xs text-muted-foreground mb-1">
                  {t("app.bookingScheduler.hourlyRate")}
                </p>
                <p className="font-brand text-2xl tabular-nums">
                  {formatPrice(helper.hourlyRate)}
                </p>
              </motion.div>
            )}
          </div>
        </motion.div>

        {/* Service Type Selector */}
        <motion.div variants={shouldAnimate ? itemVariants : {}} className="px-4 sm:px-6 pb-4">
          <label className="mb-1.5 block text-sm font-medium">
            {hasServices ? t("app.bookingScheduler.theHelpersListing") : t("app.bookingScheduler.typeOfGardenWork")}
          </label>
          <div className="flex flex-wrap gap-2">
            {hasServices &&
              services!.map((svc) => (
                <button
                  key={svc.listingId}
                  type="button"
                  onClick={() => {
                    setServiceType(svc.serviceType);
                    setListingId(svc.listingId);
                    setBudget(String(svc.priceCents / 100));
                  }}
                  className={cn(
                    "min-h-11 rounded-md border px-3 py-2 text-left text-sm transition-colors",
                    listingId === svc.listingId
                      ? "bg-primary text-primary-foreground border-primary"
                      : "border-input bg-card text-foreground hover:border-primary",
                  )}
                >
                  {svc.title}, {formatPrice(svc.priceCents)}
                </button>
              ))}
            {!hasServices && SERVICE_TYPES.map((type) => (
              <motion.button
                key={type.value}
                whileHover={shouldAnimate ? { scale: 1.05 } : {}}
                whileTap={shouldAnimate ? { scale: 0.95 } : {}}
                onClick={() => setServiceType(type.value)}
                className={cn(
                  "min-h-10 rounded-full border px-3.5 text-sm transition-colors",
                  serviceType === type.value
                    ? "bg-primary text-primary-foreground border-primary"
                    : "border-input bg-card text-foreground hover:border-primary",
                )}
              >
                {tm(type.label)}
              </motion.button>
            ))}
          </div>
          {!hasServices && (
            <p className="mt-2 text-xs text-muted-foreground">
              {t("app.bookingScheduler.thisHelperDoesntHaveA")}
            </p>
          )}
        </motion.div>

        {/* Address Input */}
        <motion.div variants={shouldAnimate ? itemVariants : {}} className="px-4 sm:px-6 pb-4">
          <label className="mb-1.5 block text-sm font-medium">{t("app.bookingScheduler.addressInFreiburgStreetAnd")}</label>
          <input
            type="text"
            value={address}
            onChange={(e) => setPlace({ ...place, address: e.target.value })}
            placeholder={t("app.bookingScheduler.eG79102Freiburg", { addressExample: addressExample(0) })}
            autoComplete="street-address"
            className="w-full min-h-11 px-3 py-2.5 bg-card rounded-md border border-input focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring text-foreground placeholder:text-muted-foreground"
          />
          {addressIssues.length > 0 ? (
            <ul className="mt-1 space-y-0.5 text-xs text-destructive" role="alert">
              {addressIssues.map((i) => (
                <li key={i.message}>
                  {tm(i.message)}
                  {i.example ? t("app.bookingScheduler.example", { example: tm(i.example) }) : ""}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-xs text-muted-foreground">{t("app.bookingScheduler.bookingsAreCurrentlyOnlyPossible")}</p>
          )}
          <label className="mb-1.5 block text-sm font-medium mt-4" htmlFor="booking-district">
            {t("app.bookingScheduler.districtTheHelperSeesThis")}
          </label>
          <select
            id="booking-district"
            value={district}
            onChange={(e) => setPlace({ ...place, district: e.target.value as GigDistrict | "" })}
            className="w-full min-h-11 px-3 py-2.5 bg-card rounded-md border border-input focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring text-foreground"
          >
            <option value="">{t("app.bookingScheduler.chooseADistrict")}</option>
            {GIG_DISTRICTS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
          <p className="mt-1 text-xs text-muted-foreground">
            {t("app.bookingScheduler.theHelperOnlySeesThe")}
          </p>
          <RememberAddress {...remember} />
        </motion.div>

        {/* Budget Input */}
        <motion.div variants={shouldAnimate ? itemVariants : {}} className="px-4 sm:px-6 pb-4">
          <label className="mb-1.5 block text-sm font-medium">
            {listingId ? t("app.bookingScheduler.listedPrice") : t("app.bookingScheduler.yourSuggestedPrice")}
          </label>
          <input
            type="number"
            min="1"
            step="0.5"
            value={budget}
            readOnly={!!listingId}
            onChange={(e) => setBudget(e.target.value)}
            placeholder={t("app.bookingScheduler.eg50")}
            className="w-full min-h-11 px-3 py-2.5 bg-card rounded-md border border-input focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring text-foreground placeholder:text-muted-foreground"
          />
        </motion.div>

        <motion.div
          variants={shouldAnimate ? itemVariants : {}}
          className="mx-6 border-t border-border"
        />

        {/* Week Navigation */}
        <motion.div variants={shouldAnimate ? itemVariants : {}} className="p-4 pb-4 sm:p-6 sm:pb-4">
          <div className="flex items-center justify-between">
            <motion.button
              whileHover={shouldAnimate ? { scale: 1.05 } : {}}
              whileTap={shouldAnimate ? { scale: 0.95 } : {}}
              onClick={() => handleWeekChange("prev")}
              aria-label={t("app.bookingScheduler.changeWeek")} className="flex size-11 items-center justify-center rounded-md hover:bg-muted"
            >
              <ChevronLeft className="w-5 h-5 text-muted-foreground" />
            </motion.button>
            <h3 className="font-semibold text-foreground">{weekRange}</h3>
            <motion.button
              whileHover={shouldAnimate ? { scale: 1.05 } : {}}
              whileTap={shouldAnimate ? { scale: 0.95 } : {}}
              onClick={() => handleWeekChange("next")}
              aria-label={t("app.bookingScheduler.changeWeek")} className="flex size-11 items-center justify-center rounded-md hover:bg-muted"
            >
              <ChevronRight className="w-5 h-5 text-muted-foreground" />
            </motion.button>
          </div>
        </motion.div>

        {/* Daily Schedule */}
        <motion.div variants={shouldAnimate ? itemVariants : {}} className="px-4 sm:px-6 pb-6 space-y-4">
          {schedule.map((day) => (
            <motion.div key={day.date} className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="font-medium text-foreground">
                  {tm(day.dayName)}, {formatDayLabel(day.date, intl)}
                </h4>
                {!day.hasAvailability && (
                  <span className="text-sm text-muted-foreground">{t("app.bookingScheduler.noAvailability")}</span>
                )}
              </div>

              {day.hasAvailability && (
                <div className="flex flex-wrap gap-2">
                  {day.slots.map((slot) => (
                    <motion.button
                      key={`${day.date}-${slot.time}`}
                      variants={
                        shouldAnimate
                          ? {
                              hidden: { opacity: 0, scale: 0.8 },
                              visible: { opacity: 1, scale: 1 },
                            }
                          : {}
                      }
                      whileHover={shouldAnimate && slot.available ? { scale: 1.05, y: -2 } : {}}
                      whileTap={shouldAnimate && slot.available ? { scale: 0.98 } : {}}
                      onClick={() => slot.available && handleTimeSlotClick(day.date, slot.time)}
                      disabled={!slot.available}
                      className={cn(
                        "min-h-10 rounded-full border px-3.5 text-sm transition-colors",
                        slot.available
                          ? "bg-background border-border hover:border-border hover:bg-muted cursor-pointer text-foreground"
                          : "bg-muted/50 border-border/30 text-muted-foreground cursor-not-allowed opacity-60",
                      )}
                    >
                      <Clock className="w-3 h-3 inline-block mr-1" />
                      {slot.time}
                    </motion.button>
                  ))}
                </div>
              )}
            </motion.div>
          ))}
        </motion.div>
      </motion.div>

      {/* Confirmation View */}
      <motion.div
        initial={false}
        animate={{ y: showConfirmationView ? "0%" : "100%", opacity: showConfirmationView ? 1 : 0 }}
        transition={{ type: "spring", stiffness: 300, damping: 30 }}
        className="absolute top-0 left-0 w-full h-full bg-card"
      >
        <div className="space-y-6 p-4 sm:p-6">
          <div className="flex items-center justify-between">
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={handleBackToMain}
              className="flex items-center gap-2 text-muted-foreground hover:text-foreground transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
              <span className="text-sm font-medium">{t("app.common.back")}</span>
            </motion.button>
            <h3 className="text-lg font-semibold text-foreground">{t("app.bookingScheduler.confirmBooking")}</h3>
            <div></div>
          </div>

          {/* Helper info summary */}
          <div className="flex items-center gap-4 p-4 bg-muted rounded-lg">
            {helper.imageUrl ? (
              <img
                src={helper.imageUrl}
                alt={helper.name}
                className="w-12 h-12 rounded-lg object-cover"
              />
            ) : (
              <div
                aria-hidden
                className="w-12 h-12 rounded-lg bg-primary/15 text-primary flex items-center justify-center text-lg font-semibold"
              >
                {helper.name.trim().charAt(0).toUpperCase() || "?"}
              </div>
            )}
            <div>
              <h4 className="font-semibold text-foreground">{helper.name}</h4>
              <p className="text-sm text-muted-foreground">{t(helper.title)}</p>
            </div>
          </div>

          {selectedTimeSlot && (
            <div className="space-y-4">
              <div className="text-center">
                <p className="text-sm text-muted-foreground mb-2">
                  {t("app.bookingScheduler.yourAppointment")}
                </p>
                <div className="bg-primary/10 border border-primary/20 rounded-lg p-4">
                  <p className="text-lg font-semibold text-foreground">
                    {tm(selectedTimeSlot.dayName)}, {formatDayLabel(selectedTimeSlot.day, intl)}
                  </p>
                  <p className="text-xl font-bold text-primary">
                    <Clock className="w-4 h-4 inline mr-1" />
                    {selectedTimeSlot.time}
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex justify-between items-center py-2 border-b border-border">
                  <span className="text-muted-foreground">{t("app.common.service")}</span>
                  <span className="text-foreground font-medium">{serviceLabel || "-"}</span>
                </div>
                <div className="flex justify-between items-center py-2 border-b border-border">
                  <span className="text-muted-foreground">{t("app.common.address")}</span>
                  <span className="text-foreground font-medium">{address || "-"}</span>
                </div>
                <div className="flex justify-between items-center py-2 border-b border-border">
                  <span className="text-muted-foreground">{t("app.bookingScheduler.district2")}</span>
                  <span className="text-foreground font-medium">{district || "-"}</span>
                </div>
                <div className="flex justify-between items-center py-2 border-b border-border">
                  <span className="text-muted-foreground">{t("app.common.price")}</span>
                  <span className="text-foreground font-medium">{budget ? `${budget} €` : "-"}</span>
                </div>
              </div>
            </div>
          )}

          <div className="mb-3">
            <ContractNotice partner="helper" />
          </div>
          {missing.length > 0 && (
            <p className="text-sm font-medium text-warning" role="status">
              {t("app.bookingScheduler.stillMissingGoBackAnd", { x: missing.join(", ") })}
            </p>
          )}
          <motion.button
            whileHover={shouldAnimate ? { scale: 1.02 } : {}}
            whileTap={shouldAnimate ? { scale: 0.98 } : {}}
            onClick={handleConfirmBooking}
            disabled={!selectedTimeSlot || !serviceType || !address || !district || !budgetCents || addressIssues.length > 0}
            className="w-full py-3 rounded-lg font-semibold transition-all bg-primary hover:bg-primary/90 text-primary-foreground border disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {t("app.bookingScheduler.sendBookingRequest")}
          </motion.button>
        </div>
      </motion.div>
    </motion.div>
  );
}
