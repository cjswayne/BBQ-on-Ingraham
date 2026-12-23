import { useCallback, useEffect, useState } from "react";

import { apiClient } from "../api/client.js";
import AdminPasswordGate from "../components/AdminPasswordGate.jsx";
import { EditRSVPModal } from "../components/EditRSVPModal.jsx";
import { RSVPCard } from "../components/RSVPCard.jsx";
import { RSVPFormUnified } from "../components/RSVPFormUnified.jsx";
import { RsvpListSkeleton, SkeletonBlock } from "../components/ThanksgivingSkeleton.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { useAdminMode } from "../hooks/useAdminMode.js";
import { assignAvatarColors } from "./Home.jsx";
import "./christmas-theme.css";
import { CHRISTMAS_GAME } from "../config/christmasGame.js";

const EVENT_SLUG = "christmas";
// The page always shows at least this many people coming, filling the gap with an "And N more" row
const MIN_SHOWN_HEADCOUNT = 5;
// Classic dishes guests can claim. A dish drops off the list once someone RSVPs with it.
const CHRISTMAS_DISHES = [
  "Ham",
  "Prime rib",
  "Roast turkey",
  "Mashed potatoes",
  "Gravy",
  "Stuffing",
  "Roasted vegetables",
  "Green bean casserole",
  "Mac and cheese",
  "Dinner rolls",
  "Salad",
  "Deviled eggs",
  "Christmas cookies",
  "Pie",
  "Yule log",
  "Game day snacks",
  "Eggnog",
  "Hot cocoa",
  "Mulled wine",
  "Wine"
];

/**
 * Lists the dishes nobody has claimed yet.
 * @param {Array<{ food?: string }>} rsvps - Current RSVPs for the event.
 * @returns {string[]} Unclaimed dishes, in list order.
 */
const getUnclaimedDishes = (rsvps = []) => {
  const claimed = new Set(rsvps.map((rsvp) => String(rsvp.food || "").trim().toLowerCase()).filter(Boolean));
  return CHRISTMAS_DISHES.filter((dish) => !claimed.has(dish.toLowerCase()));
};
// Holiday avatar tints for guests without a profile photo
const HOLIDAY_AVATAR_COLORS = ["#B3202A", "#1F5135", "#D4A73A", "#7A1520", "#2E6B47", "#C9433C", "#8A6A1F", "#3F7D5A"];
const DIRECTIONS_URL =
  "https://www.google.com/maps/dir/?api=1&destination=4262+Ingraham+St,+San+Diego,+CA+92109";

// Christmas palette for this page only (the rest of the site keeps the BBQ palette)
const XMAS = {
  red: "#B3202A",
  pine: "#1F5135",
  gold: "#D4A73A",
  ink: "#173A26",
  cream: "#FBF7F0"
};

// Simple snowflake used as decoration in the hero
const Snowflake = ({ className = "", color = XMAS.pine, style }) => (
  <svg
    aria-hidden="true"
    className={className}
    fill="none"
    stroke={color}
    strokeLinecap="round"
    strokeWidth="6"
    style={style}
    viewBox="0 0 100 100"
  >
    {[0, 60, 120].map((angle) => (
      <g key={angle} transform={`rotate(${angle} 50 50)`}>
        <path d="M50 6V94" />
        <path d="M50 22L40 12M50 22L60 12" />
        <path d="M50 78L40 88M50 78L60 88" />
      </g>
    ))}
  </svg>
);

const InfoRow = ({ icon, title, children }) => (
  <div className="flex items-start gap-3 text-start">
    <span className="mt-0.5 shrink-0" style={{ color: XMAS.red }}>
      {icon}
    </span>
    <div>
      <p className="font-medium leading-none" style={{ color: XMAS.ink }}>
        {title}
      </p>
      {children}
    </div>
  </div>
);

const CalendarIcon = () => (
  <svg aria-hidden="true" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
    <path d="M4 7a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2v-12z" />
    <path d="M16 3v4" />
    <path d="M8 3v4" />
    <path d="M4 11h16" />
  </svg>
);

const PinIcon = () => (
  <svg aria-hidden="true" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
    <path d="M9 11a3 3 0 1 0 6 0a3 3 0 0 0 -6 0" />
    <path d="M17.657 16.657l-4.243 4.243a2 2 0 0 1 -2.827 0l-4.244 -4.243a8 8 0 1 1 11.314 0z" />
  </svg>
);

const DishIcon = () => (
  <svg aria-hidden="true" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
    <path d="M19 3v12h-5c-.023 -3.681 .184 -7.406 5 -12zm0 12v6h-1v-3m-10 -14v17m-3 -17v3a3 3 0 1 0 6 0v-3" />
  </svg>
);


const TvIcon = () => (
  <svg aria-hidden="true" className="h-8 w-8" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24">
    <path d="M3 9a2 2 0 0 1 2 -2h14a2 2 0 0 1 2 2v9a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2l0 -9" />
    <path d="M16 3l-4 4l-4 -4" />
  </svg>
);

/**
 * One team in the matchup: its logo when there is one, else its initial.
 * @param {{ team: { name: string, logoUrl?: string } }} props - Team to show.
 * @returns {JSX.Element} Logo and team name.
 */
const TeamBadge = ({ team }) => (
  <div className="flex w-20 flex-col items-center gap-1">
    {team.logoUrl ? (
      <img alt={`${team.name} logo`} className="h-14 w-14 object-contain" src={team.logoUrl} />
    ) : (
      <span
        className="flex h-14 w-14 items-center justify-center rounded-full text-xl font-bold text-white"
        style={{ backgroundColor: XMAS.pine }}
      >
        {team.name.charAt(0)}
      </span>
    )}
    <span className="text-xs font-semibold" style={{ color: XMAS.ink }}>{team.name}</span>
  </div>
);

/**
 * Watch party callout. Shows the matchup from config/christmasGame.js, or
 * "Game to be announced" until it is set.
 * @returns {JSX.Element} Matchup card.
 */
const GameMatchup = () => {
  const game = CHRISTMAS_GAME;
  const kickoffLine = game
    ? [game.kickoff && `Kickoff ${game.kickoff}`, game.network && `on ${game.network}`].filter(Boolean).join(" ")
    : "";

  return (
    <div
      className="mx-auto mt-4 max-w-sm rounded-2xl border px-4 py-3"
      style={{ backgroundColor: "rgba(255, 252, 247, 0.8)", borderColor: `${XMAS.red}33` }}
    >
      <p className="text-[0.7rem] font-semibold uppercase tracking-[0.2em]" style={{ color: XMAS.red }}>
        Christmas game watch party
      </p>
      {game ? (
        <>
          <div className="mt-2 flex items-center justify-center gap-5">
            <TeamBadge team={game.away} />
            <span className="text-2xl font-bold italic" style={{ color: XMAS.pine }}>
              v
            </span>
            <TeamBadge team={game.home} />
          </div>
          {kickoffLine || game.note ? (
            <p className="mt-2 text-xs" style={{ color: XMAS.ink }}>
              {[kickoffLine && `${kickoffLine}.`, game.note].filter(Boolean).join(" ")}
            </p>
          ) : null}
        </>
      ) : (
        <div className="mt-2 flex flex-col items-center gap-1">
          <span style={{ color: XMAS.pine }}>
            <TvIcon />
          </span>
          <p className="text-sm font-semibold" style={{ color: XMAS.ink }}>
            Game to be announced
          </p>
          <p className="text-xs opacity-75" style={{ color: XMAS.ink }}>
            Check back soon to see which game we are watching.
          </p>
        </div>
      )}
    </div>
  );
};

/**
 * Closing row of the guest list for people who are coming but not listed.
 * @param {object} props - Component props.
 * @param {number} props.count - How many more people to mention.
 * @param {boolean} props.hasListedGuests - Whether any guests are listed above this row.
 * @returns {JSX.Element} Avatar stack with "And N more".
 */
const MoreGuestsRow = ({ count, hasListedGuests }) => (
  <div className={`flex items-center gap-4 px-5 py-4 ${hasListedGuests ? "border-t border-pb-driftwood/10" : ""}`}>
    <div aria-hidden="true" className="flex w-11 shrink-0 -space-x-3">
      {HOLIDAY_AVATAR_COLORS.slice(0, Math.min(count, 3)).map((color) => (
        <span className="h-7 w-7 rounded-full ring-2 ring-[#FBF7F0]" key={color} style={{ backgroundColor: color }} />
      ))}
    </div>
    <p className="font-medium text-pb-ocean">
      {hasListedGuests ? `And ${count} more` : `${count} ${count === 1 ? "neighbor" : "neighbors"} coming`}
    </p>
  </div>
);

const ChristmasHero = ({ cancelled, headcount = 0, headcountLoading = false }) => {
  return (
    <section
      className="relative overflow-hidden rounded-[1.25rem] border shadow-xl"
      style={{
        background: `linear-gradient(135deg, ${XMAS.cream} 0%, #F3E6D3 55%, #E6D2B5 100%)`,
        borderColor: `${XMAS.red}33`
      }}
    >
      <Snowflake className="pointer-events-none absolute -right-6 -top-6 h-32 w-32 opacity-20" color={XMAS.pine} style={{ transform: "rotate(12deg)" }} />
      <Snowflake className="pointer-events-none absolute -bottom-8 -left-6 h-28 w-28 opacity-20" color={XMAS.red} style={{ transform: "rotate(-20deg)" }} />
      <Snowflake className="pointer-events-none absolute right-16 bottom-6 h-10 w-10 opacity-30" color={XMAS.gold} />
      <Snowflake className="pointer-events-none absolute left-12 top-8 h-8 w-8 opacity-25" color={XMAS.pine} />

      <div className="relative px-6 py-6 text-center sm:px-10 sm:py-10">
        <p className="text-xs font-semibold uppercase tracking-[0.22em]" style={{ color: XMAS.red }}>
          A special holiday potluck
        </p>
        <h1 className="mt-2 text-3xl font-semibold leading-tight sm:text-4xl" style={{ color: XMAS.pine }}>
          Christmas on Ingraham
        </h1>
        <p className="mx-auto mt-2 max-w-xl text-sm leading-6 sm:text-base" style={{ color: XMAS.ink }}>
          A neighborhood Christmas dinner, then the game together.
        </p>

        <GameMatchup />

        <div className="mx-auto mt-5 flex max-w-sm flex-col gap-3 text-sm">
          <InfoRow icon={<CalendarIcon />} title="Friday, December 25">
            <p className="mt-1 text-xs opacity-75" style={{ color: XMAS.ink }}>
              Starts at 5pm
            </p>
          </InfoRow>
          <InfoRow icon={<PinIcon />} title="4262 Ingraham St">
            <p className="mt-1 text-xs opacity-75" style={{ color: XMAS.ink }}>
              San Diego, CA 92109 ·{" "}
              <a className="underline underline-offset-2" href={DIRECTIONS_URL} rel="noopener noreferrer" target="_blank">
                Directions
              </a>
            </p>
          </InfoRow>
          <InfoRow icon={<DishIcon />} title="Bring a dish & a chair!">
            <p className="mt-1 text-xs opacity-75" style={{ color: XMAS.ink }}>
              Mains, sides, desserts and drinks all welcome
            </p>
          </InfoRow>
        </div>

        {!cancelled ? (
          <a
            className="mx-auto mt-5 flex max-w-sm items-center justify-center gap-2 rounded-full px-4 py-3.5 text-sm font-medium text-white shadow transition hover:brightness-110"
            href="#rsvp"
            style={{ backgroundColor: XMAS.red }}
          >
            RSVP for Christmas
          </a>
        ) : null}
        {!cancelled && headcountLoading ? (
          <div className="mt-3 flex justify-center">
            <SkeletonBlock className="h-3 w-40" />
          </div>
        ) : null}
        {!cancelled && !headcountLoading ? (
          <p className="mt-2.5 text-xs font-medium" style={{ color: XMAS.ink }}>
            {`${headcount} neighbors coming so far`}
          </p>
        ) : null}
      </div>
    </section>
  );
};

const Christmas = () => {
  const [eventData, setEventData] = useState(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [editingRsvp, setEditingRsvp] = useState(null);
  const adminMode = useAdminMode();
  const { isAuthenticated, user } = useAuth();

  const loadEvent = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage("");

    try {
      const response = await apiClient.getSpecialEvent(EVENT_SLUG);
      setEventData(response);
    } catch (error) {
      console.error("Failed to load Christmas event", error);
      setErrorMessage(error.message || "Unable to load the RSVP list");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    document.title = "Christmas on Ingraham";
    loadEvent();
  }, [loadEvent]);

  // Theme the whole page (header, cards, form, footer) while this route is open
  useEffect(() => {
    const previousTitle = document.title;
    document.body.classList.add("christmas-theme");
    return () => {
      document.body.classList.remove("christmas-theme");
      document.title = previousTitle === "Christmas on Ingraham" ? "BBQ On Ingraham" : previousTitle;
    };
  }, []);

  const handleSubmit = async (body) => {
    const response = await apiClient.createRsvp(body);
    await loadEvent();
    return response;
  };

  const handleEditSave = async (body) => {
    if (!editingRsvp?.id) {
      return;
    }

    await apiClient.updateRsvp(editingRsvp.id, body);
    await loadEvent();
    setEditingRsvp(null);
  };

  const handleEditCancel = async (rsvpId) => {
    await apiClient.cancelRsvp(rsvpId);
    await loadEvent();
    setEditingRsvp(null);
  };

  const handleAdminDeleteRsvp = async (rsvpId) => {
    try {
      await apiClient.adminCancelRsvp(rsvpId);
      await loadEvent();
    } catch (error) {
      console.error("Admin failed to cancel RSVP", error);
    }
  };

  const handleAdminToggleCancelled = async () => {
    try {
      await apiClient.adminSetEventCancelled(eventData?.event?.id, !eventData?.event?.cancelled);
      await loadEvent();
    } catch (error) {
      console.error("Admin failed to toggle event cancelled status", error);
    }
  };

  const cancelled = eventData?.event?.cancelled ?? false;
  const rsvps = eventData?.rsvps ?? [];
  const headcount = rsvps.reduce((total, rsvp) => total + (rsvp.guestCount || 1), 0);
  const shownHeadcount = Math.max(MIN_SHOWN_HEADCOUNT, headcount);
  const unlistedGuests = shownHeadcount - headcount;
  const unclaimedDishes = getUnclaimedDishes(rsvps);
  // True only on the first load; later refreshes keep showing the current list
  const isFirstLoad = isLoading && !eventData;

  if (adminMode.isAdmin && !adminMode.isAuthenticated) {
    return (
      <main className="relative z-10 mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6">
        <ChristmasHero cancelled={cancelled} headcount={shownHeadcount} headcountLoading={isFirstLoad} />
        <div className="mx-auto w-full max-w-md">
          <AdminPasswordGate onAuthenticated={adminMode.handleAuthenticated} />
        </div>
      </main>
    );
  }

  return (
    <>
      <main className="relative z-10 mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6">
        {adminMode.isAuthenticated && (
          <div className="flex items-center justify-between gap-4 rounded-lg border border-pb-palm/30 bg-pb-palm/5 px-4 py-3 text-sm text-pb-palm">
            <span>Admin mode active. You can manage Christmas RSVPs.</span>
            <button
              className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                cancelled
                  ? "border-pb-palm/40 text-pb-palm hover:bg-pb-palm/10"
                  : "border-pb-error/40 text-pb-error hover:bg-pb-error/5"
              }`}
              onClick={handleAdminToggleCancelled}
              type="button"
            >
              {cancelled ? "Uncancel event" : "Cancel event"}
            </button>
          </div>
        )}

        <ChristmasHero cancelled={cancelled} headcount={shownHeadcount} headcountLoading={isFirstLoad} />

        {cancelled && (
          <section className="rounded-lg border border-pb-error/30 bg-pb-error/5 px-5 py-5 text-center">
            <p className="text-sm font-medium uppercase tracking-[0.16em] text-pb-error">Event Cancelled</p>
            <p className="mt-2 text-lg font-medium text-pb-ocean">Christmas on Ingraham is not happening this year.</p>
          </section>
        )}

        <section className="grid grid-cols-1 gap-6 lg:grid-cols-[1.1fr_0.9fr]">
          <div className="surface-card min-w-0 overflow-hidden">
            <div className="border-b border-pb-driftwood/10 px-5 py-4">
              <h2 className="text-xl font-semibold" style={{ color: XMAS.pine }}>
                Who is coming
              </h2>
            </div>

            {isFirstLoad ? <RsvpListSkeleton /> : null}

            {errorMessage ? <p className="px-5 py-4 text-sm text-pb-error">{errorMessage}</p> : null}


            {(() => {
              const avatarColors = assignAvatarColors(rsvps, HOLIDAY_AVATAR_COLORS);
              return rsvps.map((rsvp, index) => {
                const isOwner = Boolean(isAuthenticated && user?.id && rsvp.userId === user.id);

                return (
                  <div className={index > 0 ? "border-t border-pb-driftwood/10" : ""} key={rsvp.id}>
                    <RSVPCard
                      avatarColor={avatarColors[index]}
                      isAdmin={adminMode.isAuthenticated}
                      isOwner={isOwner}
                      onAdminDelete={() => handleAdminDeleteRsvp(rsvp.id)}
                      onEdit={() => setEditingRsvp(rsvp)}
                      rsvp={rsvp}
                    />
                  </div>
                );
              });
            })()}

            {!isFirstLoad && !errorMessage && unlistedGuests > 0 ? (
              <MoreGuestsRow count={unlistedGuests} hasListedGuests={rsvps.length > 0} />
            ) : null}
          </div>

          <div className="min-w-0 space-y-4">
            <RSVPFormUnified
              cancelled={cancelled}
              eventSlug={EVENT_SLUG}
              foodCategories={unclaimedDishes}
              foodCategoriesLoading={isFirstLoad}
              foodPlaceholder="Pick a dish below or type your own"
              onSubmit={handleSubmit}
              scrollFoodChips
              submitLabel="RSVP for Christmas"
            />
          </div>
        </section>
      </main>

      <EditRSVPModal
        onCancel={handleEditCancel}
        onClose={() => setEditingRsvp(null)}
        onSave={handleEditSave}
        rsvp={editingRsvp}
      />
    </>
  );
};

export default Christmas;
