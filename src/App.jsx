import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from "motion/react";
import Court from "./components/Court";
import Play from "./components/Play";
import Shuttle from "./components/Shuttle";

const EMAIL = "nleelath@uwaterloo.ca";
const RESUME = "/Bank_Leela.pdf";

const PANES = [
  { id: "serve", label: "Serve" },
  { id: "record", label: "Record" },
  { id: "builds", label: "Builds" },
  { id: "off-court", label: "Off Court" },
  { id: "play", label: "Play" },
];

/* The old site's anchors, kept working so existing links and the sitemap do not
   break now that the panes have been renamed. */
const LEGACY_ANCHORS = {
  about: "serve",
  experience: "record",
  projects: "builds",
  hobbies: "off-court",
};

/* The three mats a visitor can play on, each after a tournament court. */
const COURTS = [
  { id: "grey", label: "Grey" },
  { id: "green", label: "Green" },
  { id: "red", label: "Red" },
];

const LINKS = [
  { label: "LinkedIn", href: "https://www.linkedin.com/in/bank-leelathanapipat" },
  { label: "GitHub", href: "https://github.com/Bank-Leela" },
  { label: "Devpost", href: "https://devpost.com/natdanai-leelathanapipat" },
  { label: "Email", href: `mailto:${EMAIL}` },
  { label: "Resume", href: RESUME },
];

const RECORD = [
  {
    company: "Digital Health Center, Chulalongkorn University",
    role: "Software Developer",
    period: "2026",
    // The one figure a broadcast would put up for each role, taken from its
    // own description.
    stat: { value: "98.7%", label: "agreement across 82 trainees" },
    description:
      "A constraint-solver dispatch platform running the Faculty of Medicine’s 6-driver fleet in daily production. Also a camera-based CPR coach on pose estimation, 98.7% agreement across 82 trainees.",
  },
  {
    // KMITL was the employer. IEEE published the paper, so the citation is a
    // link inside the description rather than a link on the organisation.
    company: "King Mongkut’s Institute of Technology Ladkrabang",
    role: "Research Assistant",
    period: "2024 to 2025",
    stat: { value: "IEEE", label: "published in Xplore" },
    description: (
      <>
        A reservoir flood-monitoring system streaming water level and flow velocity from dam
        substations over 433&nbsp;MHz Yagi-Uda telemetry.{" "}
        <Ext href="https://ieeexplore.ieee.org/abstract/document/10811073">
          Published in IEEE Xplore
        </Ext>
        .
      </>
    ),
  },
  {
    company: "ODDS-Thailand",
    role: "Software Engineering Intern",
    period: "2024",
    stat: { value: "20M", label: "entries queried faster" },
    description:
      "Responsive UI for a $300M financial platform, and query optimisation on a 20M-entry MongoDB cluster.",
    link: "https://odds.team/",
  },
  {
    company: "NurseMetrics",
    role: "Lead Developer",
    period: "2023 to 2024",
    stat: { value: "70%", label: "less time reporting" },
    description:
      "A KPI tracking app on Google Apps Script that automated data entry and cut reporting time by 70%.",
  },
];

const BUILDS = [
  {
    // Private repo, and its releases go with it, so no link yet.
    title: "Pood",
    description:
      "Free, offline dictation and voice control for Windows, Thai first. It listens locally, wakes on “wake up”, types into whatever app has focus, and runs the computer by voice: keys, app switching, and “show numbers, click 7” for anything on screen. A router sends Thai to a Thai fine-tuned Whisper and everything else to large-v3-turbo. No cloud, no word limit.",
    tech: "Python, faster-whisper, Silero VAD, CUDA",
    links: [],
  },
  {
    // The Source link is deliberately absent: the only public badminton repo is
    // the computer-vision one below, which is a different project.
    title: "Badminton Tracker",
    description:
      "Match analytics for competitive players. Casual apps stop at the running score; this keeps full match history at rally level, so performance trends across a season are reviewable instead of remembered.",
    tech: "MERN, TypeScript, Tailwind CSS, MongoDB",
    links: [],
  },
  {
    title: "Shuttle Vision",
    description:
      "Tracks the shuttlecock through broadcast match footage with a TrackNetV3 fork, then segments the video into rallies, caching each match and rendering overlays to check the tracking by eye. Groundwork for scoring individual shots.",
    tech: "Python, PyTorch, OpenCV, TrackNetV3",
    links: [{ label: "Source", href: "https://github.com/Bank-Leela/badminton_tracker" }],
  },
  {
    title: "Fleet Dispatch",
    description:
      "Books, approves, and dispatches the Faculty of Medicine’s cars at Chulalongkorn. The assignment engine places a whole day at once: long-haul trips first, a two-hour rest gap between any driver’s rounds, and a 30-day fairness score so the work is shared evenly. Postgres itself refuses a double-booked car, and the solver was fuzzed across 144,000 simulated days.",
    tech: "Next.js, TypeScript, Postgres, Prisma",
    links: [{ label: "Source", href: "https://github.com/Bank-Leela/rent_car" }],
  },
  {
    // The repo is private, so the public demo is the only link.
    title: "Tabby",
    description:
      "Photograph a restaurant receipt, tap who had what, send one link. A vision model reads the items, and the app checks them against the receipt’s own printed subtotal, so a misread is flagged before anyone pays. Every share adds up to the total exactly, to the cent, which property tests prove. No accounts: friends open the link and tap their name.",
    tech: "Next.js, TypeScript, Claude API, Postgres, Drizzle",
    links: [{ label: "Live demo", href: "https://tabby-nu.vercel.app" }],
  },
  {
    title: "Sentinel",
    description:
      "Scores transactions as they arrive and shows the reasoning behind each alert. Graph analysis pulls in the surrounding account activity, so an analyst sees the network a flagged transaction sits in rather than a number on its own. Takes CSV batches for retrospective review too. Built at GenAI Genesis.",
    tech: "Python, FastAPI, Next.js, graph analysis",
    links: [
      { label: "Source", href: "https://github.com/SarveshwarSenthilKumar/Sentinel" },
      { label: "Devpost", href: "https://devpost.com/software/sentinel-128ad4" },
    ],
  },
];

const ABOUT = [
  {
    label: "Now",
    value: "Back from a co-op at the Digital Health Center, Chulalongkorn University, where the dispatch platform I built is still running the Faculty of Medicine’s fleet.",
  },
  {
    label: "Studying",
    value: "Algorithms and data structures in C++, computer architecture down to assembly and memory systems, digital circuits in Verilog.",
  },
  {
    label: "Reaching for",
    value: "Python, TypeScript, React and Next.js, FastAPI, Postgres and Prisma, PyTorch.",
  },
  {
    label: "Away from the keyboard",
    value: "Badminton, most days. Anime, and co-op horror games with friends.",
  },
  { label: "Based", value: "Waterloo and Bangkok." },
];

/* The figures a broadcast puts up beside a player's name, all counted from the
   page itself. One-word labels, so the four hold one line in a half court; the
   paragraph above already says which class and which paper. */
const SERVE_STATS = [
  { value: "’30", label: "Class" },
  { value: RECORD.length, label: "Roles" },
  { value: BUILDS.length, label: "Builds" },
  { value: 1, label: "Paper" },
];

const MUSIC = [
  { genre: "Thai-pop", href: "https://open.spotify.com/track/34XtsYtOE2XUlgF8Iv2WUz" },
  { genre: "Japanese-pop", href: "https://open.spotify.com/track/1FOhzA4qQiyVnzVYt1KcgN" },
  { genre: "City-pop", href: "https://open.spotify.com/track/0JUWF44gfMszGNhjCF7Ufs" },
  { genre: "Hip-hop", href: "https://open.spotify.com/track/0y9uTzK9cNKSAEHnpeRG8C" },
];

/* Line icons for the Off Court cards, on one 24px grid with one stroke weight.
   Each sits beside its own heading, so they are decoration to a screen reader. */
function Icon({ children }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="h-5 w-5 shrink-0 fill-none stroke-current"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}

function ShuttlecockIcon() {
  return (
    <Icon>
      <path d="M9.5 17.5h5v1.25a2.5 2.5 0 0 1-5 0z" />
      <path d="M10 17.5 5.5 4.5M12 17.5V4M14 17.5l4.5-13M5.5 4.5c4.3-.9 8.7-.9 13 0M7.75 11h8.5" />
    </Icon>
  );
}

function GamepadIcon() {
  return (
    <Icon>
      <path d="M6 8h12a4 4 0 0 1 3.9 3.1l.8 3.6a2.6 2.6 0 0 1-4.5 2.3L16 15.2H8l-2.2 1.8a2.6 2.6 0 0 1-4.5-2.3l.8-3.6A4 4 0 0 1 6 8z" />
      <path d="M7 11.6h3M8.5 10.1v3M15.5 11h.01M17.5 12.6h.01" />
    </Icon>
  );
}

function BookIcon() {
  return (
    <Icon>
      <path d="M12 8.5V20M12 8.5a4 4 0 0 0-4-3H3v12.5h5a4 4 0 0 1 4 2 4 4 0 0 1 4-2h5V5.5h-5a4 4 0 0 0-4 3z" />
    </Icon>
  );
}

function MusicIcon() {
  return (
    <Icon>
      <path d="M9 18V5l12-2v13" />
      <circle cx="6" cy="18" r="3" />
      <circle cx="18" cy="16" r="3" />
    </Icon>
  );
}

const OFF_COURT = [
  {
    title: "Badminton",
    icon: ShuttlecockIcon,
    body: (
      <>
        I study the mechanics of the game and try to bring elite strategy to the court, mostly
        chasing the precision of{" "}
        <Ext href="https://en.wikipedia.org/wiki/Kunlavut_Vitidsarn">Kunlavut Vitidsarn</Ext>.
        Watching is half the interest: where a shot was played from, what it forced, and why a
        rally was often decided 3 shots before the point ended. I play regularly with the
        Waterloo Badminton Club, and I keep track of my own patterns closely enough that it
        eventually turned into a project.
      </>
    ),
  },
  {
    title: "Gaming",
    icon: GamepadIcon,
    body: (
      <>
        Strategy and teamwork first: Valorant, Minecraft, and co-op horror like Phasmophobia and
        Devour. What holds my attention is coordination under pressure, reading what the other
        side is set up to do and committing before you are certain. Minecraft is the opposite
        pole, building with no clock running. Co-op horror is mostly an excuse to be on a call
        with friends while everything goes wrong.
      </>
    ),
  },
  {
    title: "Anime and Manga",
    icon: BookIcon,
    body: (
      <>
        Favourites include Your Name, Clannad, and Charlotte. Two of those are Jun Maeda&rsquo;s,
        which is not an accident. I am drawn to ordinary life sharpened by a single impossible
        premise, and to stories that earn their ending slowly rather than surprising you into it.
        Your Name is the outlier, there for Shinkai&rsquo;s craft as much as the story.
      </>
    ),
  },
  {
    title: "Music",
    icon: MusicIcon,
    body: (
      <>
        How I focus and reset. Depending on the day it is{" "}
        {MUSIC.map((m, i) => (
          <span key={m.genre}>
            {i > 0 && (i === MUSIC.length - 1 ? " or " : ", ")}
            <Ext href={m.href}>{m.genre}</Ext>
          </span>
        ))}
        . Thai-pop is home and gets the most play. City-pop is what goes on for long stretches of
        work, since it sits in the background without asking for anything. Hip-hop is for the days
        that need momentum instead of calm.
      </>
    ),
  },
];

function Ext({ href, children }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className="link">
      {children}
    </a>
  );
}

/* A link that leaves the site says so. Drawn rather than typed: the arrow
   glyph is outside the font's Latin subset, and iOS swaps in an emoji. */
const Out = () => (
  <svg
    viewBox="0 0 10 10"
    aria-hidden="true"
    className="ml-1 inline-block h-[0.6em] w-[0.6em] fill-none stroke-current"
    strokeWidth="1.4"
  >
    <path d="M2 8 8 2M3.5 2H8v4.5" />
  </svg>
);

const KMH = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 });

/*
  The radar readout a broadcast puts up after a hard hit: how fast the last
  shot left, and the fastest of the visit when this one was not it. It comes up
  in the footer, on the mat beside the court controls, and goes again after a
  few seconds. Screen readers hear it through the live region in App, not from
  here.

  It used to rise out of the corner above the Smash button, which is inside the
  court, so it landed on whatever card was in that corner, and on a phone on
  the footer links too. Now it only goes where the footer row is empty. How
  much room that is depends on how the footer has wrapped, so it is measured:
  beside the controls if the reading fits there whole; then the same without
  the shot's name and the best; then over the "Court" label, which steps aside
  while it shows (the discs read as surfaces without it), whole and then short.
  On the few widths where the footer is one full row and none of that fits, it
  is not drawn at all rather than laid over a link; the live region still says
  it.
*/
const GUN_GAP = 16;

function SpeedGun({ shot, best }) {
  const anchorRef = useRef(null);
  const sizeRef = useRef(null);
  const [fit, setFit] = useState(null);

  const place = useCallback((id) => {
    const anchor = anchorRef.current;
    const gun = anchor?.querySelector(".gun");
    if (!gun) return;
    // Measured whole, once per reading: the short form only hides parts of it.
    if (!sizeRef.current || sizeRef.current.id !== id) {
      const parts = [...gun.querySelectorAll(".gun-extra")];
      const gap = parseFloat(getComputedStyle(gun).columnGap) || 0;
      sizeRef.current = {
        id,
        whole: gun.offsetWidth,
        short: gun.offsetWidth - parts.reduce((w, e) => w + e.offsetWidth + gap, 0),
      };
    }
    const { whole, short } = sizeRef.current;
    const controls = anchor.parentElement.getBoundingClientRect();
    const swatch = anchor.parentElement.querySelector(".swatch").getBoundingClientRect();
    const label = anchor.parentElement.querySelector(".court-label").getBoundingClientRect();
    const footer = anchor.closest("footer");
    // Where the empty run on the controls' row starts: the page margin, or the
    // end of the last footer link on the same row.
    let start = footer.getBoundingClientRect().left;
    for (const a of footer.querySelectorAll("ul a")) {
      const r = a.getBoundingClientRect();
      if (r.bottom > controls.top && r.top < controls.bottom) start = Math.max(start, r.right + GUN_GAP / 2);
    }
    const beside = controls.left - GUN_GAP - start;
    const labelGap = swatch.left - label.right;
    const over = swatch.left - labelGap - start;
    const options = [
      { cover: false, compact: false, room: beside, need: whole },
      { cover: false, compact: true, room: beside, need: short },
      { cover: true, compact: false, room: over, need: whole },
      { cover: true, compact: true, room: over, need: short },
    ];
    const pick = options.find((o) => o.need <= o.room);
    if (!pick) {
      setFit({ id, hidden: true, compact: true, cover: false, right: controls.width + GUN_GAP });
      return;
    }
    setFit({
      id,
      hidden: false,
      compact: pick.compact,
      cover: pick.cover,
      right: pick.cover ? controls.right - swatch.left + labelGap : controls.width + GUN_GAP,
    });
  }, []);

  // Before paint, so a reading never shows in the wrong place first.
  useLayoutEffect(() => {
    if (!shot) return undefined;
    place(shot.id);
    const onResize = () => place(shot.id);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [shot, place]);

  // A new reading is placed before it paints. One that is going keeps the
  // place it had, rather than jumping back to the default as it fades.
  const placed = shot ? (fit && fit.id === shot.id ? fit : null) : fit;

  return (
    <div
      ref={anchorRef}
      aria-hidden="true"
      data-cover={(shot && placed?.cover) || undefined}
      className="gun-anchor pointer-events-none absolute inset-y-0 flex items-center"
      style={{
        right: placed ? placed.right : `calc(100% + ${GUN_GAP}px)`,
        visibility: placed?.hidden ? "hidden" : undefined,
      }}
    >
      <AnimatePresence>
        {shot && (
          <motion.div
            key={shot.id}
            data-compact={placed?.compact || undefined}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0, transition: { duration: 0.25, ease: [0.16, 1, 0.3, 1] } }}
            exit={{ opacity: 0, transition: { duration: 0.18 } }}
            className="gun card flex w-max items-baseline gap-2.5 whitespace-nowrap px-3.5 py-1.5"
          >
            <span className="gun-extra kicker">{shot.kind === "smash" ? "Smash" : "Throw"}</span>
            <span className="figure text-[1.75rem]">{KMH.format(shot.kmh)}</span>
            <span className="kicker">km/h</span>
            {best > shot.kmh + 0.5 && (
              <span className="gun-extra kicker border-l border-rule pl-2.5">Best {KMH.format(best)}</span>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* Children resolve one after another so a pane assembles rather than appearing
   as a single block. */
const GROUP = {
  hidden: {},
  shown: { transition: { staggerChildren: 0.07, delayChildren: 0.04 } },
};

const ITEM = {
  hidden: { opacity: 0, y: 14 },
  shown: { opacity: 1, y: 0, transition: { duration: 0.45, ease: [0.16, 1, 0.3, 1] } },
};

const Serve = () => (
  <div className="pane-grid items-center">
    <div className="mx-auto max-w-[46ch] text-center">
      <motion.p
        variants={ITEM}
        // Balanced, or at tablet width it broke as four words and then "up."
        className="knock readable mx-auto text-balance text-[clamp(2.1rem,4.4vw,3.4rem)] font-medium leading-[1.06] tracking-[-0.03em]"
      >
        I build software that holds up.
      </motion.p>
      <motion.p variants={ITEM} className="knock readable prose mx-auto mt-7">
        Computer Engineering at the <Ext href="https://uwaterloo.ca/">University of Waterloo</Ext>,
        class of 2030. Research published in{" "}
        <Ext href="https://ieeexplore.ieee.org/abstract/document/10811073">IEEE Xplore</Ext>, then
        match analytics and fraud detection.
      </motion.p>
      {/* Each figure under its label, read label first. */}
      <motion.dl
        variants={ITEM}
        className="knock readable mx-auto mt-6 flex flex-wrap justify-center gap-x-6 gap-y-3"
      >
        {SERVE_STATS.map((s) => (
          <div key={s.label} className="flex flex-col-reverse items-center gap-1">
            <dt className="kicker">{s.label}</dt>
            <dd className="figure m-0">{s.value}</dd>
          </div>
        ))}
      </motion.dl>
      <motion.p
        variants={ITEM}
        className="knock readable mx-auto mt-7 flex flex-wrap justify-center gap-x-7 gap-y-2 text-[15px]"
      >
        <a href={RESUME} className="link">
          Read the resume
        </a>
        <a href={`mailto:${EMAIL}`} className="link">
          {EMAIL}
        </a>
      </motion.p>
    </div>

    {/* The far side of the net was empty, so it carries the detail the
        headline has no room for. Set flush left: five short paragraphs centred
        one under another have no edge for the eye to come back to. */}
    <dl className="facts m-0 mx-auto max-w-[44ch] self-center">
      {ABOUT.map((fact) => (
        <motion.div key={fact.label} variants={ITEM} className="knock mt-5 first:mt-0">
          <dt className="readable kicker">{fact.label}</dt>
          <dd className="readable prose pt-1 text-[16px]">{fact.value}</dd>
        </motion.div>
      ))}
    </dl>
  </div>
);

const Record = () => (
  <div className="pane-grid">
    {RECORD.map((job) => (
      <motion.article key={job.company} variants={ITEM} className="knock card mx-auto w-full max-w-[46ch]">
        <p className="kicker">{job.period}</p>
        {/* The employer is the heading and the role sits under it. Run together
            as one heading, the longer names wrapped to two and three lines and
            the role was lost in the tail of them. */}
        <h2 className="pt-1.5 text-balance text-[20px] font-medium leading-snug tracking-[-0.02em]">
          {job.link ? <Ext href={job.link}>{job.company}</Ext> : job.company}
        </h2>
        <p className="pt-1 text-[15px] text-body">{job.role}</p>
        <p className="flex items-baseline gap-2.5 pt-3.5">
          <span className="figure">{job.stat.value}</span>
          <span className="kicker min-w-0">{job.stat.label}</span>
        </p>
        <p className="prose pt-2.5 text-[16px]">{job.description}</p>
      </motion.article>
    ))}
  </div>
);

const Builds = () => (
  <div className="pane-grid">
    {BUILDS.map((project, i) => (
      <motion.article key={project.title} variants={ITEM} className="knock card mx-auto w-full max-w-[46ch]">
        {/* Numbered like a draw sheet. The list order already says it, so the
            number is only for the eye. */}
        <p className="kicker" aria-hidden="true">
          {String(i + 1).padStart(2, "0")}
        </p>
        {/* Product names, so a translated page leaves them as they are. */}
        <h2 translate="no" className="pt-1 text-balance text-[22px] font-medium tracking-[-0.02em]">
          {project.title}
        </h2>
        <p className="prose pt-1.5 text-[16px]">{project.description}</p>
        <ul aria-label="Built with" className="m-0 flex list-none flex-wrap gap-1.5 p-0 pt-3.5">
          {project.tech.split(", ").map((t) => (
            <li key={t} translate="no" className="chip">
              {t}
            </li>
          ))}
        </ul>
        {/* The links are what a visitor acts on, so they get a line of their
            own at reading size rather than trailing the stack in small type. */}
        {project.links.length > 0 && (
          <p className="flex flex-wrap gap-x-6 gap-y-1 pt-3 text-[15px]">
            {project.links.map((l) => (
              <Ext key={l.label} href={l.href}>
                {l.label}
                <Out />
              </Ext>
            ))}
          </p>
        )}
      </motion.article>
    ))}
  </div>
);

const OffCourt = () => (
  <div className="pane-grid">
    {OFF_COURT.map(({ title, icon: ItemIcon, body }) => (
      <motion.article key={title} variants={ITEM} className="knock card mx-auto w-full max-w-[46ch]">
        <h2 className="flex items-center gap-2.5 text-balance text-[19px] font-medium tracking-[-0.02em]">
          <ItemIcon />
          {title}
        </h2>
        <p className="prose pt-2 text-[16px]">{body}</p>
      </motion.article>
    ))}
  </div>
);

const CONTENT = {
  serve: Serve,
  record: Record,
  builds: Builds,
  "off-court": OffCourt,
  // Not a pane of text: the game takes the whole court (see below).
  play: null,
};

function readPane() {
  const hash = window.location.hash.replace("#", "");
  // Own-property guards: without them `#constructor` and `#__proto__` resolve
  // to prototype members and React throws on the resulting element type.
  if (Object.prototype.hasOwnProperty.call(CONTENT, hash)) return hash;
  if (Object.prototype.hasOwnProperty.call(LEGACY_ANCHORS, hash)) return LEGACY_ANCHORS[hash];
  return "serve";
}

export default function App() {
  const reduce = useReducedMotion();
  const [court, setCourt] = useState(
    () => document.documentElement.dataset.court || "grey",
  );
  const [pane, setPane] = useState(readPane);
  const [smashToken, setSmashToken] = useState(0);
  const [shot, setShot] = useState(null);
  const [best, setBest] = useState(0);
  // Set when a change of pane serves the shuttle across: that is the page
  // turning, not the visitor's shot, so it gets no reading.
  const paneSmash = useRef(false);

  const onShot = useCallback(({ kind, kmh }) => {
    if (kind === "smash" && paneSmash.current) {
      paneSmash.current = false;
      return;
    }
    setShot({ kind, kmh, id: performance.now() });
    setBest((b) => Math.max(b, kmh));
  }, []);

  useEffect(() => {
    if (!shot) return undefined;
    const t = window.setTimeout(() => setShot(null), 3200);
    return () => window.clearTimeout(t);
  }, [shot]);

  // A reading is of the page's shuttle, so it goes when that is put away.
  useEffect(() => {
    if (pane === "play") setShot(null);
  }, [pane]);

  // A layout effect, so the attribute lands before any child's passive effect
  // runs. React fires children's effects first, and the shuttle reads its
  // colours from the stylesheet when the court changes; with a plain effect it
  // read the outgoing palette every time and painted itself into the mat.
  useLayoutEffect(() => {
    document.documentElement.dataset.court = court;
    try {
      localStorage.setItem("court", court);
    } catch (e) {
      /* storage unavailable; the court still applies for this page view */
    }
    // Read back from the stylesheet, which has just restyled for the new court,
    // so the hexes live in one place here rather than two.
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", getComputedStyle(document.documentElement).getPropertyValue("--mat").trim());
  }, [court]);

  useEffect(() => {
    const onHash = () => setPane(readPane());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const pick = useCallback(
    (id) => (event) => {
      // A modified click is the browser's: a new tab, a new window, a download.
      // Only a plain click switches the pane in place.
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
      event.preventDefault();
      history.replaceState(null, "", id === "serve" ? " " : `#${id}`);
      setPane(id);
      // The Play pane has its own shuttle, and the page's is put away for it.
      if (id === "play") return;
      // The shuttle carries the change: one smash across the incoming pane.
      paneSmash.current = true;
      setSmashToken((n) => n + 1);
    },
    [],
  );

  const smash = useCallback(() => setSmashToken((n) => n + 1), []);

  // On the Play pane the footer button starts a new match instead.
  const [restartToken, setRestartToken] = useState(0);
  const restart = useCallback(() => setRestartToken((n) => n + 1), []);

  // A pane taller than the court scrolls inside <main>, and nothing else on the
  // page says so: there is no scrollbar on a phone or a trackpad Mac, and the
  // last visible line just looks like the end. `moreBelow` drives a cue that is
  // shown only while there is something left to scroll to.
  const mainRef = useRef(null);
  const paneNode = useRef(null);
  const observer = useRef(null);
  const [moreBelow, setMoreBelow] = useState(false);

  const checkMore = useCallback(() => {
    const el = mainRef.current;
    // 2px of slack: a fractional scroll position never quite meets the bottom.
    if (el) setMoreBelow(el.scrollHeight - el.scrollTop - el.clientHeight > 2);
  }, []);

  const measure = useCallback(() => {
    const el = mainRef.current;
    if (!el) return;
    // Whether the pane fits the court at all, with the spacers above and below
    // it squeezed to their minimum (0.75rem each; see `.court-scroll` in
    // index.css). Taken from the pane's own height, which the spacers do not
    // affect, so setting the flag cannot change the answer it was set from.
    const pane = paneNode.current;
    if (pane) {
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
      el.toggleAttribute("data-overflow", pane.offsetHeight + 1.5 * rem > el.clientHeight);
    }
    checkMore();
  }, [checkMore]);

  const getObserver = useCallback(() => {
    if (!observer.current) observer.current = new ResizeObserver(measure);
    return observer.current;
  }, [measure]);

  useEffect(() => {
    const ro = getObserver();
    ro.observe(mainRef.current);
    if (paneNode.current) ro.observe(paneNode.current);
    return () => ro.disconnect();
  }, [getObserver]);

  // Every pane is a fresh node, and its height (not <main>'s) is what changes
  // when the content does, so each one is observed as it mounts. A new pane
  // also starts at the top instead of inheriting the last one's scroll.
  const paneRef = useCallback(
    (node) => {
      const ro = getObserver();
      if (paneNode.current) ro.unobserve(paneNode.current);
      paneNode.current = node;
      if (!node) return;
      ro.observe(node);
      if (mainRef.current) mainRef.current.scrollTop = 0;
    },
    [getObserver],
  );

  // The scrollbar shows only while the pane is moving. The flag is written
  // straight onto the node: a state update here would re-render the whole page
  // on every scroll event just to recolour a scrollbar.
  const scrollIdle = useRef(0);
  const onMainScroll = useCallback(() => {
    // Scrolling moves the pane, it does not resize it: only the cue needs
    // looking at again, not the fit.
    checkMore();
    const el = mainRef.current;
    if (!el) return;
    el.dataset.scrolling = "";
    window.clearTimeout(scrollIdle.current);
    scrollIdle.current = window.setTimeout(() => {
      delete el.dataset.scrolling;
    }, 900);
  }, [checkMore]);

  useEffect(() => () => window.clearTimeout(scrollIdle.current), []);

  // The skip link moves focus itself rather than following its href: a hash
  // change here means a change of pane, and #content is not one.
  const skipToContent = useCallback((event) => {
    event.preventDefault();
    mainRef.current?.focus();
  }, []);

  const scrollMore = useCallback(() => {
    const el = mainRef.current;
    el?.scrollBy({ top: el.clientHeight * 0.8, behavior: reduce ? "auto" : "smooth" });
  }, [reduce]);

  const Pane = CONTENT[pane];

  // Every animation here, layout ones included, defers to a reduced-motion
  // setting.
  return (
    <MotionConfig reducedMotion="user">
      <a href="#content" onClick={skipToContent} className="skip-link">
        Skip to content
      </a>

      {/*
        The mat covers the whole window and the court is marked out in the
        middle of it. The furniture sits on the mat outside the lines, the way
        the umpire's chair and the line judges do, and the reading matter sits
        inside them. The whole window is still the shuttle's court.
      */}
      <div className="relative z-10 grid h-[100dvh] grid-rows-[auto_minmax(0,1fr)_auto] gap-y-3 overflow-hidden px-4 py-4 md:gap-y-4 md:px-10 md:py-7">
        {/* One row on a wide window; on a phone the name takes a line and the
            panes the next. Stacked in a column beside the name, as they were,
            the four links cost the court a fifth of a phone's height. */}
        <header className="flex flex-wrap items-baseline justify-between gap-x-8">
          <h1 className="m-0 whitespace-nowrap text-[19px] font-semibold tracking-[-0.035em] md:text-[21px]">
            <a
              href="#serve"
              translate="no"
              className="underline-offset-[5px] hover:underline hover:decoration-[1.5px]"
            >
              Bank Leelathanapipat
            </a>
          </h1>

          <nav aria-label="Panes">
            {/* The padding is the tap target; the negative margin keeps the
                first and last labels on the page margin all the same. */}
            <ul className="-mx-2.5 m-0 flex list-none p-0 text-[15px]">
              {PANES.map((p) => (
                <li key={p.id}>
                  <a
                    href={`#${p.id}`}
                    onClick={pick(p.id)}
                    aria-current={pane === p.id ? "page" : undefined}
                    className={`relative block px-2.5 py-1.5 transition-colors ${
                      pane === p.id ? "text-ink" : "text-body hover:text-ink"
                    }`}
                  >
                    {p.label}
                    {/* One marker shared by the four links, so it slides along
                        to the pane being opened rather than blinking across. */}
                    {pane === p.id && (
                      <motion.span
                        layoutId="pane-marker"
                        aria-hidden="true"
                        transition={{ type: "spring", stiffness: 520, damping: 42 }}
                        className="absolute inset-x-2.5 bottom-0.5 h-[1.5px] bg-current"
                      />
                    )}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </header>

        <section
          aria-label="Court"
          data-play={pane === "play" || undefined}
          className="court-box relative min-h-0"
        >
          <Court />
          {/* Centred with `my-auto` on the pane, not `items-center` here:
              centring pushes overflow out of BOTH ends, and the half above the
              scroll origin can never be reached. On a phone that hid the top of
              every pane taller than the screen. Auto margins centre when the
              pane fits and fall to zero when it does not. */}
          <main
            ref={mainRef}
            id="content"
            // In the tab order, so a pane taller than the court can be scrolled
            // from the keyboard, and so the skip link has somewhere to land.
            tabIndex={0}
            onScroll={onMainScroll}
            // Where it sits on the court, and its padding, are in index.css,
            // in the court's own units.
            className="court-scroll overflow-y-auto overflow-x-hidden"
          >
            <AnimatePresence mode="wait">
              {Pane && (
                <motion.div
                  key={pane}
                  variants={GROUP}
                  initial={reduce ? false : "hidden"}
                  animate="shown"
                  exit={reduce ? undefined : { opacity: 0, y: -10, transition: { duration: 0.2 } }}
                  ref={paneRef}
                  // The entrance slides items up into place. A transform is not a
                  // resize, so the observer never sees it settle; check again.
                  onAnimationComplete={measure}
                  className="my-auto w-full shrink-0"
                >
                  <Pane />
                </motion.div>
              )}
            </AnimatePresence>
          </main>

          {/* The game plays across the whole court, seen from the side, and
              fades the lines out in favour of its own. */}
          <AnimatePresence>
            {pane === "play" && <Play key="play" restartToken={restartToken} />}
          </AnimatePresence>

          {/* Two words, set into the back line where the net meets it. Below
              the court it sat where the shuttle comes to rest, and a click
              there grabbed the shuttle instead. */}
          <AnimatePresence>
            {moreBelow && (
              <motion.button
                key="more"
                type="button"
                onClick={scrollMore}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                aria-label="Scroll down for more"
                className="more-cue readable meta px-2 hover:text-ink"
              >
                More <span aria-hidden="true" className="nudge">&darr;</span>
              </motion.button>
            )}
          </AnimatePresence>
        </section>

        <footer className="flex flex-wrap items-center justify-between gap-x-8 gap-y-2">
          <ul className="-mx-2 m-0 flex list-none flex-wrap p-0">
            {LINKS.map((l) => (
              <li key={l.label}>
                <a
                  href={l.href}
                  target={l.href.startsWith("http") ? "_blank" : undefined}
                  rel={l.href.startsWith("http") ? "noreferrer" : undefined}
                  className="block px-2 py-1.5 text-[14px] text-meta transition-colors hover:text-ink"
                >
                  {l.label}
                </a>
              </li>
            ))}
          </ul>

          {/* The surfaces are shown, not named: three discs in the mats' own
              colours say what the control does before it is tried, which the
              words "Grey Green Red" alone did not. */}
          <div className="relative ml-auto flex items-center gap-x-5">
            <SpeedGun shot={shot} best={best} />
            <div role="group" aria-label="Court surface" className="flex items-center gap-x-3.5">
              <span aria-hidden="true" className="court-label kicker">
                Court
              </span>
              {COURTS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCourt(c.id)}
                  aria-pressed={court === c.id}
                  aria-label={c.label}
                  title={`${c.label} court`}
                  className="swatch"
                  style={{ "--swatch": `var(--mat-${c.id})` }}
                />
              ))}
            </div>
            <button
              type="button"
              onClick={pane === "play" ? restart : smash}
              className="rounded-full border border-rule px-3.5 py-1 text-[13px] tracking-[0.01em] text-ink transition-colors hover:border-ink"
            >
              {pane === "play" ? "New match" : "Smash"}
            </button>
          </div>
        </footer>
      </div>

      {/* What the speed gun shows, said aloud. */}
      <p className="sr-only" aria-live="polite">
        {shot ? `${shot.kind === "smash" ? "Smash" : "Throw"}, ${KMH.format(shot.kmh)} kilometres per hour` : ""}
      </p>

      <div className="arena" aria-hidden="true" />

      <Shuttle smashToken={smashToken} court={court} onShot={onShot} parked={pane === "play"} />
    </MotionConfig>
  );
}
