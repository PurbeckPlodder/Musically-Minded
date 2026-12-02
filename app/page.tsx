"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import charts from "../data/charts.json";

type Chart = (typeof charts)[number];
type Track = Chart["tracks"][number];
type QuizTrack = Track & { year: number; chartDate: string };
type Phase = "welcome" | "playing" | "reveal" | "complete";
type QuizSelection =
  | { type: "year"; year: number; label: string }
  | {
      type: "decade";
      startYear: number;
      endYear: number;
      label: string;
    };

const DECADES = [
  { startYear: 1980, endYear: 1989, label: "80s" },
  { startYear: 1990, endYear: 1999, label: "90s" },
  { startYear: 2000, endYear: 2009, label: "2000s" },
  { startYear: 2010, endYear: 2019, label: "2010s" },
  { startYear: 2020, endYear: 2029, label: "2020s" },
] as const;

type AppleTrack = {
  artistName: string;
  trackName: string;
  previewUrl?: string;
  trackViewUrl?: string;
};

type AppleSearchResponse = {
  results: AppleTrack[];
};

const DEFAULT_DURATION_SECONDS = 30;
const QUIZ_LENGTH = 20;

function normalizeGuess(value: string) {
  return value.toLocaleLowerCase("en").replace(/[^a-z0-9]/g, "");
}

function parseQuizSelection(value: string): QuizSelection {
  const [type, rawValue] = value.split(":");
  if (type === "decade") {
    const decade = DECADES.find(
      (item) => item.startYear === Number(rawValue),
    );
    if (decade) return { type: "decade", ...decade };
  }

  const year = Number(rawValue);
  const validYear = charts.some((item) => item.year === year) ? year : 1984;
  return { type: "year", year: validYear, label: String(validYear) };
}

function formatChartWeek(chartDate: string) {
  const weekStart = new Date(`${chartDate}T12:00:00`);
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekEnd.getDate() + 6);
  const month = weekEnd.toLocaleDateString("en-GB", { month: "long" });
  return `${weekStart.getDate()}–${weekEnd.getDate()} ${month} ${weekEnd.getFullYear()}`;
}

async function findApplePreview(track: Track, signal: AbortSignal) {
  const term = encodeURIComponent(`${track.title} ${track.artist}`);
  const response = await fetch(
    `https://itunes.apple.com/search?country=gb&entity=song&limit=10&term=${term}`,
    { signal, headers: { Accept: "application/json" } },
  );
  if (!response.ok) throw new Error("Apple's preview search is temporarily unavailable.");

  const result = (await response.json()) as AppleSearchResponse;
  const targetTitle = normalizeGuess(track.title);
  const targetArtist = normalizeGuess(track.artist);
  const titleMatches = result.results.filter((candidate) => {
    const candidateTitle = normalizeGuess(candidate.trackName);
    return (
      candidateTitle === targetTitle ||
      candidateTitle.startsWith(targetTitle) ||
      targetTitle.startsWith(candidateTitle)
    );
  });
  const matchingTrack =
    titleMatches.find((candidate) => {
      const candidateArtist = normalizeGuess(candidate.artistName);
      return (
        candidateArtist === targetArtist ||
        candidateArtist.includes(targetArtist) ||
        targetArtist.includes(candidateArtist)
      );
    }) ?? titleMatches[0];

  return {
    previewUrl: matchingTrack?.previewUrl ?? null,
    trackUrl: matchingTrack?.trackViewUrl ?? null,
  };
}

function shuffleTracks(tracks: QuizTrack[]) {
  const shuffled = [...tracks];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
  }
  return shuffled;
}

function selectQuizTracks(tracks: QuizTrack[]) {
  const rounds: QuizTrack[] = [];

  while (rounds.length < QUIZ_LENGTH && tracks.length > 0) {
    const shuffled = shuffleTracks(tracks);
    const previousTrack = rounds[rounds.length - 1];
    if (
      previousTrack &&
      shuffled.length > 1 &&
      shuffled[0].year === previousTrack.year &&
      shuffled[0].title === previousTrack.title &&
      shuffled[0].artist === previousTrack.artist
    ) {
      [shuffled[0], shuffled[1]] = [shuffled[1], shuffled[0]];
    }
    rounds.push(...shuffled.slice(0, QUIZ_LENGTH - rounds.length));
  }

  return rounds;
}

export default function Home() {
  const [selectionValue, setSelectionValue] = useState("year:1984");
  const [phase, setPhase] = useState<Phase>("welcome");
  const [rounds, setRounds] = useState<QuizTrack[]>([]);
  const [roundIndex, setRoundIndex] = useState(0);
  const [durationSeconds, setDurationSeconds] = useState(DEFAULT_DURATION_SECONDS);
  const [remaining, setRemaining] = useState(DEFAULT_DURATION_SECONDS);
  const [guess, setGuess] = useState("");
  const [activeSuggestionIndex, setActiveSuggestionIndex] = useState(-1);
  const [submitted, setSubmitted] = useState(false);
  const [correct, setCorrect] = useState(0);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [trackUrl, setTrackUrl] = useState<string | null>(null);
  const [previewStatus, setPreviewStatus] = useState<
    "loading" | "ready" | "missing" | "error"
  >("loading");
  const audioRef = useRef<HTMLAudioElement>(null);

  const selection = useMemo(
    () => parseQuizSelection(selectionValue),
    [selectionValue],
  );
  const selectedCharts = useMemo(
    () =>
      charts.filter((item) =>
        selection.type === "year"
          ? item.year === selection.year
          : item.year >= selection.startYear && item.year <= selection.endYear,
      ),
    [selection],
  );
  const quizTracks = useMemo(
    () =>
      selectedCharts.flatMap((item) =>
        item.tracks
          .filter((chartTrack) => chartTrack.position <= 10)
          .map((chartTrack) => ({
            ...chartTrack,
            year: item.year,
            chartDate: item.chartDate,
          })),
      ),
    [selectedCharts],
  );
  const decadeTrackCount = selectedCharts.reduce(
    (count, item) =>
      count + item.tracks.filter((chartTrack) => chartTrack.position <= 10).length,
    0,
  );
  const chart = selectedCharts[0] ?? charts[0];
  const track = rounds[roundIndex];
  const linkedChart =
    (track && charts.find((item) => item.year === track.year)) ?? chart;
  const totalRounds = phase === "welcome" ? QUIZ_LENGTH : rounds.length;
  const progress =
    phase === "welcome" || totalRounds === 0
      ? 0
      : Math.min(roundIndex + 1, totalRounds);
  const suggestions = useMemo(() => {
    const normalizedGuess = normalizeGuess(guess);
    if (!normalizedGuess) return [];

    const seenTitles = new Set<string>();
    return rounds.filter((candidate) => {
      const normalizedTitle = normalizeGuess(candidate.title);
      if (
        !normalizedTitle.startsWith(normalizedGuess) ||
        seenTitles.has(normalizedTitle)
      ) {
        return false;
      }
      seenTitles.add(normalizedTitle);
      return true;
    });
  }, [guess, rounds]);
  const revealAnswer = useCallback(() => {
    const player = audioRef.current;
    if (player) {
      player.pause();
      player.currentTime = 0;
    }
    setRemaining(0);
    setPhase("reveal");
  }, []);
  const chartWeekLabel = chart ? formatChartWeek(chart.chartDate) : "";

  useEffect(() => {
    if (phase !== "playing") return;
    if (remaining === 0) {
      revealAnswer();
      return;
    }

    const timeout = window.setTimeout(
      () => setRemaining((value) => value - 1),
      1000,
    );
    return () => window.clearTimeout(timeout);
  }, [phase, remaining, revealAnswer]);

  useEffect(() => {
    if (phase !== "playing" || !track) return;

    const controller = new AbortController();
    setPreviewStatus("loading");
    setPreviewUrl(null);
    setTrackUrl(null);

    findApplePreview(track, controller.signal)
      .then((result) => {
        setPreviewUrl(result.previewUrl ?? null);
        setTrackUrl(result.trackUrl ?? null);
        setPreviewStatus(result.previewUrl ? "ready" : "missing");
      })
      .catch((error: unknown) => {
        if (error instanceof Error && error.name === "AbortError") return;
        setPreviewStatus("error");
      });

    return () => controller.abort();
  }, [phase, track]);

  function startQuiz() {
    setRounds(selectQuizTracks(quizTracks));
    setRoundIndex(0);
    setRemaining(durationSeconds);
    setGuess("");
    setActiveSuggestionIndex(-1);
    setSubmitted(false);
    setCorrect(0);
    setPhase("playing");
  }

  function submitGuess(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (phase !== "playing" || !track || !guess.trim() || submitted) return;

    const isCorrect = normalizeGuess(guess) === normalizeGuess(track.title);
    if (isCorrect) setCorrect((score) => score + 1);
    setSubmitted(true);
  }

  function nextRound() {
    if (roundIndex === rounds.length - 1) {
      setPhase("complete");
      return;
    }
    setRoundIndex((index) => index + 1);
    setRemaining(durationSeconds);
    setGuess("");
    setActiveSuggestionIndex(-1);
    setSubmitted(false);
    setPhase("playing");
  }

  function handleGuessKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      setActiveSuggestionIndex(-1);
      return;
    }
    if (suggestions.length === 0) return;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveSuggestionIndex((index) =>
        index >= suggestions.length - 1 ? 0 : index + 1,
      );
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveSuggestionIndex((index) =>
        index <= 0 ? suggestions.length - 1 : index - 1,
      );
    } else if (event.key === "Enter" && activeSuggestionIndex >= 0) {
      event.preventDefault();
      setGuess(suggestions[activeSuggestionIndex].title);
      setActiveSuggestionIndex(-1);
    }
  }

  return (
    <main className="page-shell">
      <div className="ambient ambient-left" aria-hidden="true" />
      <div className="ambient ambient-right" aria-hidden="true" />

      <header className="topbar">
        <a className="brand" href="./" aria-label="Chart Rewind home">
          <span className="brand-mark" aria-hidden="true">CR</span>
          <span>CHART REWIND</span>
        </a>
        <span className="topbar-note">A little trip through the UK charts</span>
        <span className="decade-pill">UK SINGLES · 1980–2026</span>
      </header>

      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow"><span className="eyebrow-dot" /> THIS DAY IN CHART HISTORY</p>
          <h1>How well do<br />you know the <span>UK charts?</span></h1>
          <p className="hero-intro">
            Pick a year or decade for a 20-question challenge drawn at random
            from the UK chart Top 10 snapshots.
          </p>
          <div className="hero-meta">
            <span className="meta-icon" aria-hidden="true">♫</span>
            <span>Official chart history</span>
            <span className="meta-divider" />
            <span>Apple Music previews</span>
          </div>
        </div>
        <div className="hero-art" aria-hidden="true">
          <div className="orbit orbit-one" />
          <div className="orbit orbit-two" />
          <div className="record">
            <div className="record-groove groove-one" />
            <div className="record-groove groove-two" />
            <div className="record-groove groove-three" />
            <div className="record-label"><span>UK</span><small>HITS</small></div>
          </div>
          <div className="spark spark-one">✳</div>
          <div className="spark spark-two">✳</div>
          <div className="art-caption">SIDE A<br /><span>1980–2026</span></div>
        </div>
      </section>

      <section className="quiz-card">
        <div className="card-topline">
          <div>
            <p className="card-kicker">YOUR UK CHART TIME MACHINE</p>
            <h2>{phase === "complete" ? "That's a wrap!" : phase === "welcome" ? "Pick a year or decade." : `Track ${roundIndex + 1} of ${totalRounds}`}</h2>
          </div>
          {phase !== "welcome" && phase !== "complete" && (
            <div className="round-counter">
              <span>{String(roundIndex + 1).padStart(2, "0")}</span>
              <span className="counter-slash">/</span>
              <span>{totalRounds}</span>
            </div>
          )}
        </div>

        {phase !== "welcome" && phase !== "complete" && (
          <div className="progress-track" aria-label={`Track ${progress} of ${totalRounds}`}>
            <div className="progress-fill" style={{ width: `${(progress / totalRounds) * 100}%` }} />
          </div>
        )}

        {phase === "welcome" && (
          <div className="welcome-panel">
            <div className="welcome-details">
              <div className="year-picker">
                <label htmlFor="year-picker">CHOOSE YOUR QUIZ</label>
                <select
                  id="year-picker"
                  value={selectionValue}
                  onChange={(event) => setSelectionValue(event.target.value)}
                >
                  {charts.map((item) => (
                    <option key={item.year} value={`year:${item.year}`}>
                      {item.year} · Top 10
                    </option>
                  ))}
                  <optgroup label="Decade challenge · Top 10 from each year">
                    {DECADES.map((decade) => {
                      const trackCount = charts
                        .filter(
                        (item) =>
                          item.year >= decade.startYear &&
                          item.year <= decade.endYear,
                        )
                        .reduce(
                          (count, item) =>
                            count +
                            item.tracks.filter(
                              (chartTrack) => chartTrack.position <= 10,
                            ).length,
                          0,
                        );
                      return (
                        <option
                          key={decade.startYear}
                          value={`decade:${decade.startYear}`}
                        >
                          {decade.label} · {trackCount} songs
                        </option>
                      );
                    })}
                  </optgroup>
                </select>
              </div>
              <p className="chart-caption">
                {selection.type === "year" ? (
                  <>Top 10 in the UK Official Singles Chart week covering 21 November: <strong>{chartWeekLabel}</strong>.</>
                ) : (
                  <>
                    {decadeTrackCount} songs from the Top 10 snapshots for the
                    available years in the {selection.label} UK charts.
                  </>
                )}
                {" "}Each quiz has {QUIZ_LENGTH} questions; songs may repeat in a year quiz.
                {" "}Data is one November snapshot per year, not every weekly Top 10.
              </p>
              <div className="duration-setting">
                <div className="duration-heading">
                  <label htmlFor="preview-duration">PREVIEW LENGTH</label>
                  <output htmlFor="preview-duration">{durationSeconds} seconds</output>
                </div>
                <input
                  id="preview-duration"
                  className="duration-slider"
                  type="range"
                  min="5"
                  max="30"
                  step="5"
                  value={durationSeconds}
                  onChange={(event) => setDurationSeconds(Number(event.target.value))}
                />
                <div className="duration-scale" aria-hidden="true">
                  <span>5 sec</span>
                  <span>30 sec</span>
                </div>
              </div>
            </div>
            <button className="primary-button" onClick={startQuiz} disabled={quizTracks.length === 0}>
              <span className="button-play" aria-hidden="true">▶</span>
              Start the quiz
              <span className="button-arrow" aria-hidden="true">↗</span>
            </button>
            <p className="legal-note">
              Clues use short song previews from Apple&apos;s Search API. No lyric
              text is reproduced.
            </p>
          </div>
        )}

        {(phase === "playing" || phase === "reveal") && track && (
          <div className="game-panel">
            <div className="game-toolbar">
              <div className="chart-date-tag">
                <span className="mini-star" aria-hidden="true">✦</span>
                {track.year} CHART · {formatChartWeek(track.chartDate).toUpperCase()}
              </div>
              <div className={`timer ${remaining <= 8 ? "timer-urgent" : ""}`}>
                <span className="timer-icon" aria-hidden="true">◷</span>
                00:{String(remaining).padStart(2, "0")}
              </div>
            </div>

            <div className="clue-box">
              <div className="clue-disc" aria-hidden="true">
                <div className="clue-disc-label">?</div>
              </div>
              <div className="clue-content">
                <p className="clue-label">YOUR AUDIO CLUE</p>
                <h3>Listen closely.</h3>
                {previewStatus === "loading" && <p className="preview-message">Finding the preview…</p>}
                {previewUrl && (
                  <audio ref={audioRef} className="audio-player" controls preload="none" src={previewUrl}>
                    Your browser does not support audio playback.
                  </audio>
                )}
                {previewUrl && trackUrl && (
                  <a className="preview-link" href={trackUrl} target="_blank" rel="noreferrer">
                    Open this track in Apple Music ↗
                  </a>
                )}
                {previewStatus === "missing" && (
                  <p className="preview-message">
                    No preview is available for this track.
                    {trackUrl && <> <a href={trackUrl} target="_blank" rel="noreferrer">Open in Apple Music ↗</a></>}
                  </p>
                )}
                {previewStatus === "error" && (
                  <p className="preview-message">Couldn&apos;t load the preview. The timer is still running.</p>
                )}
              </div>
              <div className="clue-wave" aria-hidden="true"><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /></div>
            </div>

            <form className="guess-form" onSubmit={submitGuess}>
              <label htmlFor="guess">WHAT&apos;S THE SONG?</label>
              <div className="guess-row">
                <div className="guess-input-wrap">
                  <input
                    id="guess"
                    autoComplete="off"
                    role="combobox"
                    aria-autocomplete="list"
                    aria-expanded={suggestions.length > 0}
                    aria-controls={suggestions.length > 0 ? "song-suggestions" : undefined}
                    aria-activedescendant={
                      activeSuggestionIndex >= 0
                        ? `song-suggestion-${activeSuggestionIndex}`
                        : undefined
                    }
                    placeholder="Type your guess…"
                    value={guess}
                    onChange={(event) => {
                      setGuess(event.target.value);
                      setActiveSuggestionIndex(-1);
                    }}
                    onKeyDown={handleGuessKeyDown}
                    disabled={submitted || phase === "reveal"}
                  />
                  {suggestions.length > 0 && (
                    <ul
                      className="guess-suggestions"
                      id="song-suggestions"
                      role="listbox"
                    >
                      {suggestions.map((suggestion, index) => (
                        <li
                          className="guess-suggestion"
                          id={`song-suggestion-${index}`}
                          key={`${normalizeGuess(suggestion.title)}-${suggestion.year}`}
                          role="option"
                          aria-selected={activeSuggestionIndex === index}
                          onMouseDown={(event) => event.preventDefault()}
                          onClick={() => {
                            setGuess(suggestion.title);
                            setActiveSuggestionIndex(-1);
                          }}
                        >
                          <span>{suggestion.title}</span>
                          <small>{suggestion.artist}</small>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <button className="submit-button" type="submit" disabled={!guess.trim() || submitted || phase === "reveal"}>
                  {submitted ? "Locked in" : "Lock it in"} <span aria-hidden="true">↗</span>
                </button>
              </div>
              <div className="guess-foot">
                <span>{submitted ? (normalizeGuess(guess) === normalizeGuess(track.title) ? "That's right — nice one!" : "Guess saved. The answer is coming…") : "Start typing for UK chart song suggestions. The answer reveals when the timer runs out."}</span>
                <span className="points-note">1 point per correct song</span>
              </div>
            </form>

            {phase === "playing" && (
              <div className="game-actions">
                <span>Skip reveals the answer and stops playback.</span>
                <button className="skip-button" type="button" onClick={revealAnswer}>
                  Skip this track <span aria-hidden="true">→</span>
                </button>
              </div>
            )}

            {phase === "reveal" && (
              <div className="reveal-box">
                <div className="reveal-top">
                  <span className="reveal-label">THE REVEAL</span>
                  <span className="reveal-rank">NO. {track.position} IN THE CHART</span>
                </div>
                <h3>{track.title}</h3>
                <p className="reveal-artist">by {track.artist}</p>
                <div className="reveal-bottom">
                  <span>Your score: <strong>{correct} / {totalRounds}</strong></span>
                  <button className="next-button" onClick={nextRound}>
                    {roundIndex === rounds.length - 1 ? "See my score" : "Next track"} <span aria-hidden="true">→</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {phase === "complete" && (
          <div className="complete-panel">
            <div className="score-seal" aria-hidden="true">
              <span>{correct}</span><small>OUT OF {totalRounds}</small>
            </div>
            <p className="score-message">
              {correct >= Math.ceil(totalRounds * 0.8) ? "Stone-cold chart legend." : correct >= Math.ceil(totalRounds * 0.5) ? "You know your way around a jukebox." : "Time for another spin?"}
            </p>
            <p className="score-caption">You got <strong>{correct} of {totalRounds}</strong> songs right in the {selection.label} quiz.</p>
            <button className="primary-button play-again" onClick={startQuiz}>
              <span className="button-play" aria-hidden="true">↻</span>
              Play again
              <span className="button-arrow" aria-hidden="true">↗</span>
            </button>
          </div>
        )}
      </section>

      <footer className="site-footer">
        <span>Made for people who still know the words.</span>
        <a href={`https://www.officialcharts.com/charts/singles-chart/${linkedChart.chartDate.replace(/-/g, "")}/7501/`} target="_blank" rel="noreferrer">
          UK Chart data: Official Charts Company · {track ? track.year : selection.label} ↗
        </a>
      </footer>
    </main>
  );
}
